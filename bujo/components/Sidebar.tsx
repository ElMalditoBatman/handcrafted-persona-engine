import Link from "next/link";
import { listGoals, listQuests, listTrackers, tagCloud } from "@/lib/db";
import { todayStr } from "@/lib/dates";
import Calendar from "./Calendar";
import InsightsCard from "./InsightsCard";
import TrackerPanel from "./TrackerPanel";

export default function Sidebar({ year, month }: { year: number; month: number }) {
  const today = todayStr();
  const trackers = listTrackers(today);
  const quests = listQuests().filter((q) => q.status === "active").slice(0, 5);
  const goals = listGoals().filter((g) => g.status === "active").slice(0, 5);
  const tags = tagCloud();

  return (
    <aside className="sidebar">
      <div className="card">
        <Calendar year={year} month={month} />
      </div>

      <div className="card">
        <h3 className="module-title">
          Today&apos;s trackers <Link href="/trackers">manage</Link>
        </h3>
        <TrackerPanel trackers={trackers} date={today} />
      </div>

      <div className="card">
        <h3 className="module-title">
          Active quests <Link href="/quests">all</Link>
        </h3>
        {quests.length === 0 && (
          <p className="insights-hint">No active quests. Start an adventure.</p>
        )}
        {quests.map((q) => {
          const done = q.steps.filter((s) => s.done).length;
          const total = q.steps.length;
          const pct = total === 0 ? 0 : Math.round((done / total) * 100);
          return (
            <div key={q.id} className="progress-item">
              <div className="p-head">
                <span className="p-title" title={q.title}>
                  ⚔️ {q.title}
                </span>
                <span className="p-num">
                  {done}/{total}
                </span>
              </div>
              <div className={`bar${pct >= 100 ? " done" : ""}`}>
                <span style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="card">
        <h3 className="module-title">
          Goals <Link href="/goals">all</Link>
        </h3>
        {goals.length === 0 && (
          <p className="insights-hint">No goals yet. Aim at something.</p>
        )}
        {goals.map((g) => {
          const pct = Math.min(100, Math.round((g.progress / g.target) * 100));
          return (
            <div key={g.id} className="progress-item">
              <div className="p-head">
                <span className="p-title" title={g.title}>
                  🎯 {g.title}
                </span>
                <span className="p-num">
                  {g.progress}/{g.target} {g.unit}
                </span>
              </div>
              <div className={`bar${pct >= 100 ? " done" : ""}`}>
                <span style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      <InsightsCard />

      {tags.length > 0 && (
        <div className="card">
          <h3 className="module-title">Tags</h3>
          <div className="tag-row">
            {tags.map((t) => (
              <Link
                key={t.name}
                href={`/tags/${encodeURIComponent(t.name)}`}
                className="tag"
              >
                #{t.name}
                <span className="count">{t.count}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
