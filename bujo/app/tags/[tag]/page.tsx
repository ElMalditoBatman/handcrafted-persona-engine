import PostCard from "@/components/PostCard";
import Sidebar from "@/components/Sidebar";
import { postsByTag } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function TagPage({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  const name = decodeURIComponent(tag);
  const posts = postsByTag(name);
  const now = new Date();

  return (
    <main className="layout">
      <section className="feed">
        <h1 className="page-heading">
          #{name}
          <small>
            {posts.length} {posts.length === 1 ? "entry" : "entries"}
          </small>
        </h1>
        {posts.length === 0 ? (
          <div className="card empty-state">
            <p>No entries with this tag.</p>
          </div>
        ) : (
          posts.map((p) => <PostCard key={p.id} post={p} />)
        )}
      </section>
      <Sidebar year={now.getFullYear()} month={now.getMonth() + 1} />
    </main>
  );
}
