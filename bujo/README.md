# ~/journal — personal bullet-journal blog platform

A single-user, LiveJournal-inspired daily journal with bullet-journal modules:
habit trackers, personal quests, goals, a clickable calendar, and AI-powered
auto-tagging and insights.

## Features

- **Daily entries** — markdown posts with a mood, shown newest-first in a
  LiveJournal-style feed.
- **Clickable calendar** — days with entries are highlighted; click one to jump
  to everything you wrote that day.
- **Auto-generated tags** — leave the tag field empty and tags are generated
  from your entry's content on save (or press *✨ Auto-generate* in the editor).
  Tags become clickable archives and a sidebar tag cloud.
- **Trackers** — daily checks, counters and scales (water, sleep, reading…)
  with one-tap logging from the sidebar.
- **Quests** — multi-step personal adventures with progress bars.
- **Goals** — measurable targets that auto-complete when you hit the number.
- **AI insights** — an on-demand module that reads your recent entries,
  tracker data, quests and goals and reflects patterns back at you.

## Running it

```bash
cd bujo
npm install
npm run dev        # http://localhost:3000
```

For a production build: `npm run build && npm start`.

All data lives in a local SQLite file at `bujo/data/bujo.db` — back that one
file up and you've backed up your journal.

## Enabling the AI features (optional)

The app works without any AI configuration: tags fall back to keyword
extraction and the insights module explains it's disabled.

To enable AI, copy `.env.example` to `.env` and point it at any
OpenAI-compatible chat completions endpoint:

| Provider  | AI_BASE_URL                    | AI_API_KEY   | AI_MODEL example |
| --------- | ------------------------------ | ------------ | ---------------- |
| OpenAI    | `https://api.openai.com/v1`    | your key     | `gpt-4o-mini`    |
| Ollama    | `http://localhost:11434/v1`    | `ollama`     | `llama3.1`       |
| LM Studio | `http://localhost:1234/v1`     | `lm-studio`  | loaded model     |

This matches the OpenAI-compatible setup already used by the persona engine in
this repository, so a local model you run for the engine can double as the
journal's brain.

## Stack

Next.js (App Router) · React · SQLite via better-sqlite3 · marked ·
hand-written CSS (light & dark via `prefers-color-scheme`). No CSS framework,
no ORM, no auth — it's your personal journal, run it on your own machine or
behind your own reverse proxy.
