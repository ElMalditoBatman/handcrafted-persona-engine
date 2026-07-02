import Link from "next/link";
import type { Post } from "@/lib/db";
import { prettyDate } from "@/lib/dates";
import { renderMarkdown } from "@/lib/markdown";

export default function PostCard({ post, full = false }: { post: Post; full?: boolean }) {
  const excerpt =
    full || post.content.length <= 700
      ? post.content
      : post.content.slice(0, 700).replace(/\s+\S*$/, "") + " …";

  return (
    <article className="card post-card">
      <div className="post-meta">
        <Link href={`/day/${post.date}`} className="date-link">
          {prettyDate(post.date)}
        </Link>
        {post.mood && (
          <span className="mood" title="mood">
            {post.mood}
          </span>
        )}
      </div>
      <h2 className="post-title">
        <Link href={`/posts/${post.id}`}>{post.title}</Link>
      </h2>
      <div
        className="post-body"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(excerpt) }}
      />
      {!full && post.content.length > 700 && (
        <Link href={`/posts/${post.id}`}>Read more →</Link>
      )}
      {post.tags.length > 0 && (
        <div className="tag-row">
          {post.tags.map((t) => (
            <Link key={t} href={`/tags/${encodeURIComponent(t)}`} className="tag">
              #{t}
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}
