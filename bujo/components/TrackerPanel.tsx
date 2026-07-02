"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Tracker } from "@/lib/db";

export default function TrackerPanel({
  trackers,
  date,
}: {
  trackers: Tracker[];
  date: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<number, number>>(
    Object.fromEntries(trackers.map((t) => [t.id, t.value ?? 0]))
  );

  async function setValue(t: Tracker, value: number) {
    const v = Math.max(0, value);
    setValues((prev) => ({ ...prev, [t.id]: v }));
    await fetch(`/api/trackers/${t.id}/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, value: v }),
    });
    router.refresh();
  }

  if (trackers.length === 0) {
    return (
      <p className="insights-hint">
        No trackers yet — add water, sleep, reading… anything you want to track daily.
      </p>
    );
  }

  return (
    <div>
      {trackers.map((t) => {
        const v = values[t.id] ?? 0;
        const hit = v >= t.target;
        return (
          <div key={t.id} className="tracker-row">
            <span className="t-icon">{t.icon}</span>
            <span className="t-name" title={t.name}>
              {t.name}
            </span>
            <span className="t-controls">
              {t.kind === "check" ? (
                <button
                  className={`check-btn${v > 0 ? " done" : ""}`}
                  onClick={() => setValue(t, v > 0 ? 0 : 1)}
                  aria-label={`Toggle ${t.name}`}
                >
                  {v > 0 ? "✓" : ""}
                </button>
              ) : (
                <>
                  <button className="count-btn" onClick={() => setValue(t, v - 1)}>
                    −
                  </button>
                  <span className="t-value">
                    <span className={hit ? "hit" : ""}>
                      {v % 1 === 0 ? v : v.toFixed(1)}
                    </span>
                    /{t.target}
                    {t.unit ? ` ${t.unit}` : ""}
                  </span>
                  <button className="count-btn" onClick={() => setValue(t, v + 1)}>
                    +
                  </button>
                </>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
