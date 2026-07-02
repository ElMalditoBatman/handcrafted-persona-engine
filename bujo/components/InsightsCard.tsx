"use client";

import { useState } from "react";
import { marked } from "marked";

export default function InsightsCard() {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [text, setText] = useState("");

  async function generate() {
    setState("loading");
    try {
      const res = await fetch("/api/ai/insights", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setText(data.error ?? "Something went wrong.");
        setState("error");
        return;
      }
      setText(data.insights);
      setState("done");
    } catch {
      setText("Could not reach the server.");
      setState("error");
    }
  }

  return (
    <div className="card">
      <h3 className="module-title">✨ AI Insights</h3>
      {state === "idle" && (
        <p className="insights-hint">
          Ask your journal for patterns in your recent entries, trackers, quests and
          goals.
        </p>
      )}
      {state === "error" && <p className="insights-hint">{text}</p>}
      {state === "done" && (
        <div
          className="insights-body"
          dangerouslySetInnerHTML={{
            __html: marked.parse(text.replace(/</g, "&lt;"), { async: false }) as string,
          }}
        />
      )}
      <button className="btn ghost small" onClick={generate} disabled={state === "loading"}>
        {state === "loading" ? "Reflecting…" : state === "done" ? "Regenerate" : "Generate insights"}
      </button>
    </div>
  );
}
