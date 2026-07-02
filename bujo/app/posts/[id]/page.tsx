import { notFound } from "next/navigation";
import PostActions from "@/components/PostActions";
import PostCard from "@/components/PostCard";
import Sidebar from "@/components/Sidebar";
import { getPost } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = getPost(Number(id));
  if (!post) notFound();

  const [year, month] = post.date.split("-").map(Number);

  return (
    <main className="layout">
      <section className="feed">
        <PostCard post={post} full />
        <div className="card">
          <PostActions postId={post.id} />
        </div>
      </section>
      <Sidebar year={year} month={month} />
    </main>
  );
}
