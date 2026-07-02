import { notFound } from "next/navigation";
import PostEditor from "@/components/PostEditor";
import { getPost } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = getPost(Number(id));
  if (!post) notFound();

  return (
    <main className="layout" style={{ gridTemplateColumns: "1fr" }}>
      <section className="feed">
        <h1 className="page-heading">Edit entry</h1>
        <PostEditor post={post} />
      </section>
    </main>
  );
}
