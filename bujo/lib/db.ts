import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new Database(path.join(DATA_DIR, "bujo.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS posts (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL,
      content     TEXT NOT NULL,
      date        TEXT NOT NULL,             -- YYYY-MM-DD
      mood        TEXT NOT NULL DEFAULT '',
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_posts_date ON posts(date);

    CREATE TABLE IF NOT EXISTS tags (
      id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS post_tags (
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      tag_id  INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (post_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS trackers (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL,
      icon       TEXT NOT NULL DEFAULT '📌',
      kind       TEXT NOT NULL DEFAULT 'check',  -- check | counter | scale
      target     REAL NOT NULL DEFAULT 1,
      unit       TEXT NOT NULL DEFAULT '',
      sort       INTEGER NOT NULL DEFAULT 0,
      archived   INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tracker_entries (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      tracker_id INTEGER NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
      date       TEXT NOT NULL,               -- YYYY-MM-DD
      value      REAL NOT NULL DEFAULT 0,
      UNIQUE (tracker_id, date)
    );

    CREATE TABLE IF NOT EXISTS quests (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      title        TEXT NOT NULL,
      description  TEXT NOT NULL DEFAULT '',
      status       TEXT NOT NULL DEFAULT 'active',  -- active | completed | abandoned
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS quest_steps (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      quest_id INTEGER NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
      title    TEXT NOT NULL,
      done     INTEGER NOT NULL DEFAULT 0,
      sort     INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS goals (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      target      REAL NOT NULL DEFAULT 100,
      progress    REAL NOT NULL DEFAULT 0,
      unit        TEXT NOT NULL DEFAULT '%',
      deadline    TEXT,                        -- YYYY-MM-DD or NULL
      status      TEXT NOT NULL DEFAULT 'active',  -- active | completed | abandoned
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

/* ---------- types ---------- */

export interface Post {
  id: number;
  title: string;
  content: string;
  date: string;
  mood: string;
  created_at: string;
  updated_at: string;
  tags: string[];
}

export interface Tracker {
  id: number;
  name: string;
  icon: string;
  kind: "check" | "counter" | "scale";
  target: number;
  unit: string;
  sort: number;
  archived: number;
  value?: number; // value for a given date when joined
}

export interface Quest {
  id: number;
  title: string;
  description: string;
  status: "active" | "completed" | "abandoned";
  created_at: string;
  completed_at: string | null;
  steps: QuestStep[];
}

export interface QuestStep {
  id: number;
  quest_id: number;
  title: string;
  done: number;
  sort: number;
}

export interface Goal {
  id: number;
  title: string;
  description: string;
  target: number;
  progress: number;
  unit: string;
  deadline: string | null;
  status: "active" | "completed" | "abandoned";
  created_at: string;
}

/* ---------- posts ---------- */

type PostRow = Omit<Post, "tags">;

function attachTags(rows: PostRow[]): Post[] {
  const d = getDb();
  const stmt = d.prepare(
    `SELECT t.name FROM tags t JOIN post_tags pt ON pt.tag_id = t.id WHERE pt.post_id = ? ORDER BY t.name`
  );
  return rows.map((r) => ({
    ...r,
    tags: (stmt.all(r.id) as { name: string }[]).map((t) => t.name),
  }));
}

export function listPosts(limit = 20, offset = 0): Post[] {
  const rows = getDb()
    .prepare(`SELECT * FROM posts ORDER BY date DESC, id DESC LIMIT ? OFFSET ?`)
    .all(limit, offset) as PostRow[];
  return attachTags(rows);
}

export function getPost(id: number): Post | null {
  const row = getDb().prepare(`SELECT * FROM posts WHERE id = ?`).get(id) as
    | PostRow
    | undefined;
  return row ? attachTags([row])[0] : null;
}

export function postsByDate(date: string): Post[] {
  const rows = getDb()
    .prepare(`SELECT * FROM posts WHERE date = ? ORDER BY id DESC`)
    .all(date) as PostRow[];
  return attachTags(rows);
}

export function postsByTag(tag: string): Post[] {
  const rows = getDb()
    .prepare(
      `SELECT p.* FROM posts p
       JOIN post_tags pt ON pt.post_id = p.id
       JOIN tags t ON t.id = pt.tag_id
       WHERE t.name = ? ORDER BY p.date DESC, p.id DESC`
    )
    .all(tag) as PostRow[];
  return attachTags(rows);
}

export function postDatesInMonth(year: number, month: number): Set<string> {
  const prefix = `${year}-${String(month).padStart(2, "0")}-%`;
  const rows = getDb()
    .prepare(`SELECT DISTINCT date FROM posts WHERE date LIKE ?`)
    .all(prefix) as { date: string }[];
  return new Set(rows.map((r) => r.date));
}

export function createPost(p: {
  title: string;
  content: string;
  date: string;
  mood?: string;
  tags?: string[];
}): Post {
  const d = getDb();
  const info = d
    .prepare(`INSERT INTO posts (title, content, date, mood) VALUES (?, ?, ?, ?)`)
    .run(p.title, p.content, p.date, p.mood ?? "");
  const id = Number(info.lastInsertRowid);
  setPostTags(id, p.tags ?? []);
  return getPost(id)!;
}

export function updatePost(
  id: number,
  p: { title: string; content: string; date: string; mood?: string; tags?: string[] }
): Post | null {
  const d = getDb();
  const res = d
    .prepare(
      `UPDATE posts SET title = ?, content = ?, date = ?, mood = ?, updated_at = datetime('now') WHERE id = ?`
    )
    .run(p.title, p.content, p.date, p.mood ?? "", id);
  if (res.changes === 0) return null;
  if (p.tags) setPostTags(id, p.tags);
  return getPost(id);
}

export function deletePost(id: number): boolean {
  const res = getDb().prepare(`DELETE FROM posts WHERE id = ?`).run(id);
  pruneOrphanTags();
  return res.changes > 0;
}

export function setPostTags(postId: number, tags: string[]) {
  const d = getDb();
  const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  const tx = d.transaction(() => {
    d.prepare(`DELETE FROM post_tags WHERE post_id = ?`).run(postId);
    const insTag = d.prepare(`INSERT OR IGNORE INTO tags (name) VALUES (?)`);
    const getTag = d.prepare(`SELECT id FROM tags WHERE name = ?`);
    const link = d.prepare(
      `INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)`
    );
    for (const t of clean) {
      insTag.run(t);
      const { id } = getTag.get(t) as { id: number };
      link.run(postId, id);
    }
  });
  tx();
  pruneOrphanTags();
}

function pruneOrphanTags() {
  getDb()
    .prepare(`DELETE FROM tags WHERE id NOT IN (SELECT DISTINCT tag_id FROM post_tags)`)
    .run();
}

export function tagCloud(): { name: string; count: number }[] {
  return getDb()
    .prepare(
      `SELECT t.name, COUNT(pt.post_id) AS count FROM tags t
       JOIN post_tags pt ON pt.tag_id = t.id
       GROUP BY t.id ORDER BY count DESC, t.name LIMIT 30`
    )
    .all() as { name: string; count: number }[];
}

/* ---------- trackers ---------- */

export function listTrackers(date?: string): Tracker[] {
  const d = getDb();
  if (!date) {
    return d
      .prepare(`SELECT * FROM trackers WHERE archived = 0 ORDER BY sort, id`)
      .all() as Tracker[];
  }
  return d
    .prepare(
      `SELECT tr.*, COALESCE(te.value, 0) AS value FROM trackers tr
       LEFT JOIN tracker_entries te ON te.tracker_id = tr.id AND te.date = ?
       WHERE tr.archived = 0 ORDER BY tr.sort, tr.id`
    )
    .all(date) as Tracker[];
}

export function createTracker(t: {
  name: string;
  icon?: string;
  kind?: string;
  target?: number;
  unit?: string;
}): Tracker {
  const info = getDb()
    .prepare(
      `INSERT INTO trackers (name, icon, kind, target, unit) VALUES (?, ?, ?, ?, ?)`
    )
    .run(t.name, t.icon ?? "📌", t.kind ?? "check", t.target ?? 1, t.unit ?? "");
  return getDb()
    .prepare(`SELECT * FROM trackers WHERE id = ?`)
    .get(Number(info.lastInsertRowid)) as Tracker;
}

export function updateTracker(
  id: number,
  t: { name?: string; icon?: string; kind?: string; target?: number; unit?: string; archived?: number }
): boolean {
  const cur = getDb().prepare(`SELECT * FROM trackers WHERE id = ?`).get(id) as
    | Tracker
    | undefined;
  if (!cur) return false;
  getDb()
    .prepare(
      `UPDATE trackers SET name = ?, icon = ?, kind = ?, target = ?, unit = ?, archived = ? WHERE id = ?`
    )
    .run(
      t.name ?? cur.name,
      t.icon ?? cur.icon,
      t.kind ?? cur.kind,
      t.target ?? cur.target,
      t.unit ?? cur.unit,
      t.archived ?? cur.archived,
      id
    );
  return true;
}

export function deleteTracker(id: number): boolean {
  return getDb().prepare(`DELETE FROM trackers WHERE id = ?`).run(id).changes > 0;
}

export function setTrackerEntry(trackerId: number, date: string, value: number) {
  getDb()
    .prepare(
      `INSERT INTO tracker_entries (tracker_id, date, value) VALUES (?, ?, ?)
       ON CONFLICT (tracker_id, date) DO UPDATE SET value = excluded.value`
    )
    .run(trackerId, date, value);
}

export function trackerHistory(days: number): {
  name: string;
  date: string;
  value: number;
  target: number;
  kind: string;
}[] {
  return getDb()
    .prepare(
      `SELECT tr.name, te.date, te.value, tr.target, tr.kind
       FROM tracker_entries te JOIN trackers tr ON tr.id = te.tracker_id
       WHERE te.date >= date('now', ?) ORDER BY te.date`
    )
    .all(`-${days} days`) as {
    name: string;
    date: string;
    value: number;
    target: number;
    kind: string;
  }[];
}

/* ---------- quests ---------- */

export function listQuests(status?: string): Quest[] {
  const d = getDb();
  const rows = (
    status
      ? d.prepare(`SELECT * FROM quests WHERE status = ? ORDER BY id DESC`).all(status)
      : d.prepare(`SELECT * FROM quests ORDER BY status = 'active' DESC, id DESC`).all()
  ) as Omit<Quest, "steps">[];
  const stepStmt = d.prepare(
    `SELECT * FROM quest_steps WHERE quest_id = ? ORDER BY sort, id`
  );
  return rows.map((q) => ({ ...q, steps: stepStmt.all(q.id) as QuestStep[] }));
}

export function createQuest(q: {
  title: string;
  description?: string;
  steps?: string[];
}): Quest {
  const d = getDb();
  const info = d
    .prepare(`INSERT INTO quests (title, description) VALUES (?, ?)`)
    .run(q.title, q.description ?? "");
  const id = Number(info.lastInsertRowid);
  const ins = d.prepare(
    `INSERT INTO quest_steps (quest_id, title, sort) VALUES (?, ?, ?)`
  );
  (q.steps ?? []).forEach((s, i) => s.trim() && ins.run(id, s.trim(), i));
  return listQuests().find((x) => x.id === id)!;
}

export function updateQuest(
  id: number,
  q: { title?: string; description?: string; status?: string; steps?: { id?: number; title: string; done?: boolean }[] }
): boolean {
  const d = getDb();
  const cur = d.prepare(`SELECT * FROM quests WHERE id = ?`).get(id) as
    | Omit<Quest, "steps">
    | undefined;
  if (!cur) return false;
  const status = q.status ?? cur.status;
  d.prepare(
    `UPDATE quests SET title = ?, description = ?, status = ?,
     completed_at = CASE WHEN ? = 'completed' AND completed_at IS NULL THEN datetime('now')
                         WHEN ? != 'completed' THEN NULL ELSE completed_at END
     WHERE id = ?`
  ).run(q.title ?? cur.title, q.description ?? cur.description, status, status, status, id);
  if (q.steps) {
    const tx = d.transaction(() => {
      d.prepare(`DELETE FROM quest_steps WHERE quest_id = ?`).run(id);
      const ins = d.prepare(
        `INSERT INTO quest_steps (quest_id, title, done, sort) VALUES (?, ?, ?, ?)`
      );
      q.steps!.forEach((s, i) => s.title.trim() && ins.run(id, s.title.trim(), s.done ? 1 : 0, i));
    });
    tx();
  }
  return true;
}

export function toggleQuestStep(stepId: number): boolean {
  return (
    getDb()
      .prepare(`UPDATE quest_steps SET done = 1 - done WHERE id = ?`)
      .run(stepId).changes > 0
  );
}

export function deleteQuest(id: number): boolean {
  return getDb().prepare(`DELETE FROM quests WHERE id = ?`).run(id).changes > 0;
}

/* ---------- goals ---------- */

export function listGoals(): Goal[] {
  return getDb()
    .prepare(`SELECT * FROM goals ORDER BY status = 'active' DESC, id DESC`)
    .all() as Goal[];
}

export function createGoal(g: {
  title: string;
  description?: string;
  target?: number;
  unit?: string;
  deadline?: string | null;
}): Goal {
  const info = getDb()
    .prepare(
      `INSERT INTO goals (title, description, target, unit, deadline) VALUES (?, ?, ?, ?, ?)`
    )
    .run(g.title, g.description ?? "", g.target ?? 100, g.unit ?? "%", g.deadline ?? null);
  return getDb()
    .prepare(`SELECT * FROM goals WHERE id = ?`)
    .get(Number(info.lastInsertRowid)) as Goal;
}

export function updateGoal(
  id: number,
  g: {
    title?: string;
    description?: string;
    target?: number;
    progress?: number;
    unit?: string;
    deadline?: string | null;
    status?: string;
  }
): boolean {
  const cur = getDb().prepare(`SELECT * FROM goals WHERE id = ?`).get(id) as
    | Goal
    | undefined;
  if (!cur) return false;
  let status = g.status ?? cur.status;
  const progress = g.progress ?? cur.progress;
  const target = g.target ?? cur.target;
  if (g.status === undefined && progress >= target && cur.status === "active") {
    status = "completed";
  }
  getDb()
    .prepare(
      `UPDATE goals SET title = ?, description = ?, target = ?, progress = ?, unit = ?, deadline = ?, status = ? WHERE id = ?`
    )
    .run(
      g.title ?? cur.title,
      g.description ?? cur.description,
      target,
      progress,
      g.unit ?? cur.unit,
      g.deadline === undefined ? cur.deadline : g.deadline,
      status,
      id
    );
  return true;
}

export function deleteGoal(id: number): boolean {
  return getDb().prepare(`DELETE FROM goals WHERE id = ?`).run(id).changes > 0;
}
