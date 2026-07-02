import Link from "next/link";
import { notFound } from "next/navigation";
import PostCard from "@/components/PostCard";
import Sidebar from "@/components/Sidebar";
import { postsByDate } from "@/lib/db";
import { isValidDateStr, prettyDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function DayPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  if (!isValidDateStr(date)) notFound();

  const posts = postsByDate(date);
  const [year, month] = date.split("-").map(Number);

  return (
    <main className="layout">
      <section className="feed">
        <h1 className="page-heading">
          {prettyDate(date)}
          <small>
            {posts.length} {posts.length === 1 ? "entry" : "entries"}
          </small>
        </h1>
        {posts.length === 0 ? (
          <div className="card empty-state">
            <p>Nothing written on this day.</p>
            <Link href={`/posts/new?date=${date}`} className="btn">
              ✎ Write about it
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
