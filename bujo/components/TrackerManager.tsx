"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Tracker } from "@/lib/db";

const KIND_LABELS: Record<string, string> = {
  check: "Done / not done",
  counter: "Counter (e.g. glasses of water)",
  scale: "Scale (e.g. hours of sleep)",
};

export default function TrackerManager({ trackers }: { trackers: Tracker[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("💧");
  const [kind, setKind] = useState("check");
  const [target, setTarget] = useState("1");
  const [unit, setUnit] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/trackers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, icon, kind, target: Number(target) || 1, unit }),
      });
      setName("");
      setUnit("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    if (!confirm("Delete this tracker and all its history?")) return;
    await fetch(`/api/trackers/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="list-manage">
      <div className="card form-grid">
        <h3 className="module-title">Add a tracker</h3>
        <div className="form-row">
          <label className="field" style={{ flex: 2 }}>
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Drink water"
            />
          </label>
          <label className="field" style={{ maxWidth: "5.5rem" }}>
            Icon
            <input value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={4} />
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            Type
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {kind !== "check" && (
            <>
              <label className="field">
                Daily target
                <input
                  type="number"
                  min="1"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </label>
              <label className="field">
                Unit
                <input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="glasses"
                />
              </label>
            </>
          )}
        </div>
        <div>
          <button className="btn" onClick={create} disabled={busy || !name.trim()}>
            Add tracker
          </button>
        </div>
      </div>

      <div className="card">
        <h3 className="module-title">Your trackers</h3>
        {trackers.length === 0 && <p className="insights-hint">Nothing tracked yet.</p>}
        {trackers.map((t) => (
          <div key={t.id} className="tracker-row">
            <span className="t-icon">{t.icon}</span>
            <span className="t-name">
              {t.name}
              <span style={{ color: "var(--ink-faint)", fontSize: "0.8rem" }}>
                {" "}
                · {t.kind === "check" ? "daily check" : `target ${t.target}${t.unit ? ` ${t.unit}` : ""}`}
              </span>
            </span>
            <button className="btn danger small" onClick={() => remove(t.id)}>
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
