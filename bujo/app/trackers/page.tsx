import TrackerManager from "@/components/TrackerManager";
import { listTrackers } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function TrackersPage() {
  const trackers = listTrackers();
  return (
    <main className="layout" style={{ gridTemplateColumns: "1fr" }}>
      <section className="feed">
        <h1 className="page-heading">
          Daily trackers
          <small>The things you log every day — they show up in the sidebar for quick entry.</small>
        </h1>
        <TrackerManager trackers={trackers} />
      </section>
    </main>
  );
}
