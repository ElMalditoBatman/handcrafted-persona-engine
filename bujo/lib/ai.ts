/**
 * AI helpers backed by any OpenAI-compatible chat completions endpoint
 * (OpenAI, Ollama, LM Studio, llama.cpp, OpenRouter, ...).
 *
 * Configured via AI_BASE_URL / AI_API_KEY / AI_MODEL. When not configured,
 * callers fall back to non-AI behavior (see fallbackTags).
 */

export function aiConfigured(): boolean {
  const base = process.env.AI_BASE_URL ?? "";
  const key = process.env.AI_API_KEY ?? "";
  if (!base) return false;
  // OpenAI's hosted API needs a real key; local servers accept anything.
  if (base.includes("api.openai.com") && !key) return false;
  return true;
}

async function chat(system: string, user: string, maxTokens = 500): Promise<string> {
  const base = (process.env.AI_BASE_URL ?? "").replace(/\/+$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.AI_API_KEY ?? "none"}`,
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL ?? "gpt-4o-mini",
      max_tokens: maxTokens,
      temperature: 0.4,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`AI endpoint returned ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

/** Generate 3-6 short tags for a journal entry. */
export async function generateTags(title: string, content: string): Promise<string[]> {
  const raw = await chat(
    "You tag personal journal entries. Reply with ONLY a comma-separated list of 3 to 6 short lowercase tags (1-2 words each) capturing topics, activities, moods and themes. No hashtags, no explanations.",
    `Title: ${title}\n\n${content.slice(0, 6000)}`,
    100
  );
  return raw
    .replace(/#/g, "")
    .split(/[,\n]/)
    .map((t) => t.trim().toLowerCase().replace(/[.]+$/, ""))
    .filter((t) => t && t.length <= 30)
    .slice(0, 6);
}

/** Summarize recent journal + tracker activity into short insights. */
export async function generateInsights(context: string): Promise<string> {
  return chat(
    "You are the reflective sidekick inside a personal bullet journal. Given recent journal entries, habit tracker data, quests and goals, write 3-5 short, encouraging, concrete observations (patterns, streaks, things slipping, suggested next actions). Use markdown bullet points. Keep it under 120 words total. Address the writer as 'you'.",
    context,
    400
  );
}

/* ---------- non-AI fallback tagging ---------- */

const STOP_WORDS = new Set(
  `a about above after again all also am an and any are as at back be because been
   before being below between big both but by came can come could day did do does
   doing down during each even few first for from get go going good got had has have
   having he her here hers him his how i if in into is it its just like little me
   more most much my myself new no nor not now of off on once only or other our out
   over own really said same see she should so some still such than that the their
   them then there these they thing things this those through time to today too two
   under until up upon us very want was way we well went were what when where which
   while who why will with would you your yours`.split(/\s+/)
);

/** Naive keyword extraction used when no AI endpoint is configured. */
export function fallbackTags(title: string, content: string): string[] {
  const text = `${title} ${title} ${content}`.toLowerCase();
  const words = text.match(/[a-zà-öø-ÿ][a-zà-öø-ÿ'-]{3,}/gi) ?? [];
  const freq = new Map<string, number>();
  for (const w of words) {
    const word = w.replace(/^'+|'+$/g, "");
    if (STOP_WORDS.has(word) || word.length < 4) continue;
    freq.set(word, (freq.get(word) ?? 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);
}
