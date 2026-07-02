import PostEditor from "@/components/PostEditor";
import { isValidDateStr } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function NewPostPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  return (
    <main className="layout" style={{ gridTemplateColumns: "1fr" }}>
      <section className="feed">
        <h1 className="page-heading">New entry</h1>
        <PostEditor initialDate={date && isValidDateStr(date) ? date : undefined} />
      </section>
    </main>
  );
}
