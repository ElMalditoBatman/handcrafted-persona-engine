import { NextResponse } from "next/server";
import { aiConfigured, generateInsights } from "@/lib/ai";
import { listGoals, listPosts, listQuests, trackerHistory } from "@/lib/db";

export async function POST() {
  if (!aiConfigured()) {
    return NextResponse.json(
      { error: "AI is not configured. Set AI_BASE_URL / AI_API_KEY / AI_MODEL." },
      { status: 503 }
    );
  }

  const posts = listPosts(7)
    .map(
      (p) =>
        `[${p.date}] ${p.title}${p.mood ? ` (mood: ${p.mood})` : ""}\n${p.content.slice(0, 800)}`
    )
    .join("\n---\n");

  const tracking = trackerHistory(14)
    .map((t) => `${t.date} ${t.name}: ${t.value}/${t.target}`)
    .join("\n");

  const quests = listQuests()
    .filter((q) => q.status === "active")
    .map(
      (q) =>
        `${q.title}: ${q.steps.filter((s) => s.done).length}/${q.steps.length} steps done`
    )
    .join("\n");

  const goals = listGoals()
    .filter((g) => g.status === "active")
    .map((g) => `${g.title}: ${g.progress}/${g.target} ${g.unit}`)
    .join("\n");

  const context = [
    "## Recent journal entries", posts || "(none)",
    "## Tracker data (last 14 days)", tracking || "(none)",
    "## Active quests", quests || "(none)",
    "## Active goals", goals || "(none)",
  ].join("\n\n");

  try {
    const insights = await generateInsights(context);
    return NextResponse.json({ insights });
  } catch (err) {
    console.error("AI insights failed:", err);
    return NextResponse.json({ error: "AI request failed. Check your endpoint." }, { status: 502 });
  }
}
