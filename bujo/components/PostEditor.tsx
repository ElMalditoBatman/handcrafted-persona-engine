"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Post } from "@/lib/db";

const MOODS = ["😊", "😌", "🤔", "😴", "😤", "😢", "🥳", "🔥", "🌧️", "☀️"];

export default function PostEditor({
  post,
  initialDate,
}: {
  post?: Post;
  initialDate?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(post?.title ?? "");
  const [date, setDate] = useState(
    post?.date ?? initialDate ?? new Date().toLocaleDateString("sv-SE")
  );
  const [mood, setMood] = useState(post?.mood ?? "");
  const [content, setContent] = useState(post?.content ?? "");
  const [tags, setTags] = useState<string[]>(post?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [tagBusy, setTagBusy] = useState(false);
  const [tagSource, setTagSource] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function addTag(raw: string) {
    const t = raw.trim().toLowerCase().replace(/^#/, "");
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput("");
  }

  async function fetchTags(): Promise<string[]> {
    const res = await fetch("/api/ai/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    setTagSource(data.source);
    return data.tags ?? [];
  }

  async function generateTags() {
    if (!content.trim()) return;
    setTagBusy(true);
    try {
      const suggested = await fetchTags();
      setTags((prev) => [...new Set([...prev, ...suggested])]);
    } finally {
      setTagBusy(false);
    }
  }

  async function save() {
    if (!title.trim() || !content.trim()) {
      setError("A title and some content are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      // Auto-tag on save when the writer hasn't added any tags themselves.
      let finalTags = tags;
      if (finalTags.length === 0 && content.trim()) {
        try {
          finalTags = await fetchTags();
        } catch {
          finalTags = [];
        }
      }
      const res = await fetch(post ? `/api/posts/${post.id}` : "/api/posts", {
        method: post ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, date, mood, tags: finalTags }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not save the entry.");
        return;
      }
      const saved = await res.json();
      router.push(`/posts/${saved.id ?? post?.id}`);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card form-grid">
      <div className="form-row">
        <label className="field" style={{ flex: 3 }}>
          Title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What kind of day was it?"
            autoFocus
          />
        </label>
        <label className="field" style={{ flex: 1 }}>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      <div>
        <span className="field">Mood</span>
        <div className="mood-picker">
          {MOODS.map((m) => (
            <button
              key={m}
              type="button"
              className={mood === m ? "sel" : ""}
              onClick={() => setMood(mood === m ? "" : m)}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        Entry (markdown supported)
        <textarea
          rows={14}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={"Dear journal…"}
        />
      </label>

      <div>
        <span className="field">Tags</span>
        <div className="tag-editor">
          {tags.map((t) => (
            <span key={t} className="tag">
              #{t}
              <button
                type="button"
                aria-label={`Remove tag ${t}`}
                onClick={() => setTags(tags.filter((x) => x !== t))}
              >
                ×
              </button>
            </span>
          ))}
          <input
            value={tagInput}
            placeholder="add tag ⏎"
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addTag(tagInput);
              }
            }}
            onBlur={() => tagInput && addTag(tagInput)}
          />
          <button
            type="button"
            className="btn ghost small"
            onClick={generateTags}
            disabled={tagBusy || !content.trim()}
          >
            {tagBusy ? "Thinking…" : "✨ Auto-generate"}
          </button>
        </div>
        <p className="form-hint">
          {tagSource === "ai" && "Tags suggested by AI — remove any that miss the mark."}
          {tagSource === "keywords" &&
            "AI isn't configured, so tags were extracted from keywords. See .env.example to enable AI."}
          {tagSource === null &&
            "Leave empty and tags will be generated from your entry when you save."}
        </p>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="form-row">
        <button className="btn" onClick={save} disabled={saving}>
          {saving ? "Saving…" : post ? "Save changes" : "Publish entry"}
        </button>
        <button className="btn ghost" onClick={() => router.back()} disabled={saving}>
          Cancel
        </button>
      </div>
    </div>
  );
}
