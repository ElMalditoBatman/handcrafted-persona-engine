import Link from "next/link";
import PostCard from "@/components/PostCard";
import Sidebar from "@/components/Sidebar";
import { listPosts } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  if (m && /^\d{4}-\d{2}$/.test(m)) {
    const [y, mo] = m.split("-").map(Number);
    if (mo >= 1 && mo <= 12) {
      year = y;
      month = mo;
    }
  }

  const posts = listPosts(15);

  return (
    <main className="layout">
      <section className="feed">
        {posts.length === 0 ? (
          <div className="card empty-state">
            <p>Your journal is empty — every good story starts on page one.</p>
            <Link href="/posts/new" className="btn">
              ✎ Write your first entry
            </Link>
          </div>
        ) : (
          posts.map((p) => <PostCard key={p.id} post={p} />)
        )}
      </section>
      <Sidebar year={year} month={month} />
    </main>
  );
}
