"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Goal } from "@/lib/db";

export default function GoalManager({ goals }: { goals: Goal[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("100");
  const [unit, setUnit] = useState("%");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!title.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          target: Number(target) || 100,
          unit,
          deadline: deadline || null,
        }),
      });
      setTitle("");
      setTarget("100");
      setUnit("%");
      setDeadline("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function bump(g: Goal, delta: number) {
    await fetch(`/api/goals/${g.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progress: Math.max(0, g.progress + delta) }),
    });
    router.refresh();
  }

  async function setStatus(id: number, status: string) {
    await fetch(`/api/goals/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    router.refresh();
  }

  async function remove(id: number) {
    if (!confirm("Delete this goal?")) return;
    await fetch(`/api/goals/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="list-manage">
      <div className="card form-grid">
        <h3 className="module-title">Set a new goal</h3>
        <div className="form-row">
          <label className="field" style={{ flex: 2 }}>
            Goal
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Read 24 books this year"
            />
          </label>
          <label className="field">
            Target
            <input
              type="number"
              min="1"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <label className="field">
            Unit
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="books" />
          </label>
          <label className="field">
            Deadline (optional)
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </label>
        </div>
        <div>
          <button className="btn" onClick={create} disabled={busy || !title.trim()}>
            🎯 Add goal
          </button>
        </div>
      </div>

      {goals.map((g) => {
        const pct = Math.min(100, Math.round((g.progress / g.target) * 100));
        return (
          <div key={g.id} className="card">
            <div className="manage-row">
              <strong className="grow">🎯 {g.title}</strong>
              <span className={`quest-badge ${g.status}`}>{g.status}</span>
            </div>
            <div className="p-head" style={{ display: "flex", justifyContent: "space-between", marginTop: "0.5rem" }}>
              <span style={{ fontSize: "0.85rem", color: "var(--ink-soft)" }}>
                {g.progress}/{g.target} {g.unit}
                {g.deadline ? ` · due ${g.deadline}` : ""}
              </span>
              <span style={{ fontSize: "0.85rem", color: "var(--ink-faint)" }}>{pct}%</span>
            </div>
            <div className={`bar${pct >= 100 ? " done" : ""}`} style={{ margin: "0.4rem 0 0.8rem" }}>
              <span style={{ width: `${pct}%` }} />
            </div>
            <div className="post-actions">
              {g.status === "active" && (
                <>
                  <button className="btn ghost small" onClick={() => bump(g, 1)}>
                    +1 progress
                  </button>
                  <button className="btn ghost small" onClick={() => bump(g, -1)}>
                    −1
                  </button>
                  <button className="btn ghost small" onClick={() => setStatus(g.id, "completed")}>
                    🏆 Complete
                  </button>
                </>
              )}
              {g.status !== "active" && (
                <button className="btn ghost small" onClick={() => setStatus(g.id, "active")}>
                  Reopen
                </button>
              )}
              <button className="btn danger small" onClick={() => remove(g.id)}>
                Delete
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
