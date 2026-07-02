"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Quest } from "@/lib/db";

export default function QuestManager({ quests }: { quests: Quest[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!title.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/quests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          steps: steps.split("\n").map((s) => s.trim()).filter(Boolean),
        }),
      });
      setTitle("");
      setDescription("");
      setSteps("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleStep(stepId: number) {
    await fetch(`/api/quests/steps/${stepId}`, { method: "PATCH" });
    router.refresh();
  }

  async function setStatus(id: number, status: string) {
    await fetch(`/api/quests/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    router.refresh();
  }

  async function remove(id: number) {
    if (!confirm("Delete this quest?")) return;
    await fetch(`/api/quests/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="list-manage">
      <div className="card form-grid">
        <h3 className="module-title">Begin a new quest</h3>
        <div className="form-row">
          <label className="field" style={{ flex: 2 }}>
            Quest title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Learn to play the hurdy-gurdy"
            />
          </label>
        </div>
        <label className="field">
          Why this quest? (optional)
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Because bards get all the good stories."
          />
        </label>
        <label className="field">
          Steps — one per line
          <textarea
            rows={4}
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
            placeholder={"Find a teacher\nPractice 10 hours\nPlay one full song"}
          />
        </label>
        <div>
          <button className="btn" onClick={create} disabled={busy || !title.trim()}>
            ⚔️ Start quest
          </button>
        </div>
      </div>

      {quests.map((q) => {
        const done = q.steps.filter((s) => s.done).length;
        const pct = q.steps.length === 0 ? 0 : Math.round((done / q.steps.length) * 100);
        return (
          <div key={q.id} className="card">
            <div className="manage-row">
              <strong className="grow">⚔️ {q.title}</strong>
              <span className={`quest-badge ${q.status}`}>{q.status}</span>
            </div>
            {q.description && <p style={{ margin: "0.35rem 0", color: "var(--ink-soft)" }}>{q.description}</p>}
            {q.steps.length > 0 && (
              <>
                <div className={`bar${pct >= 100 ? " done" : ""}`} style={{ margin: "0.6rem 0" }}>
                  <span style={{ width: `${pct}%` }} />
                </div>
                <ul className="step-list">
                  {q.steps.map((s) => (
                    <li key={s.id} className={s.done ? "done" : ""}>
                      <button
                        className={`check-btn${s.done ? " done" : ""}`}
                        onClick={() => toggleStep(s.id)}
                        aria-label={`Toggle step ${s.title}`}
                      >
                        {s.done ? "✓" : ""}
                      </button>
                      <span className="step-title">{s.title}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="post-actions">
              {q.status === "active" ? (
                <>
                  <button className="btn ghost small" onClick={() => setStatus(q.id, "completed")}>
                    🏆 Complete
                  </button>
                  <button className="btn ghost small" onClick={() => setStatus(q.id, "abandoned")}>
                    Abandon
                  </button>
                </>
              ) : (
                <button className="btn ghost small" onClick={() => setStatus(q.id, "active")}>
                  Reopen
                </button>
              )}
              <button className="btn danger small" onClick={() => remove(q.id)}>
                Delete
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
