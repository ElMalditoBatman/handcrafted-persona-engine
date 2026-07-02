"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

export default function PostActions({ postId }: { postId: number }) {
  const router = useRouter();

  async function remove() {
    if (!confirm("Delete this entry? This cannot be undone.")) return;
    const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="post-actions">
      <Link href={`/posts/${postId}/edit`} className="btn ghost small">
        Edit
      </Link>
      <button className="btn danger small" onClick={remove}>
        Delete
      </button>
    </div>
  );
}
