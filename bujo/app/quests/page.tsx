import QuestManager from "@/components/QuestManager";
import { listQuests } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function QuestsPage() {
  const quests = listQuests();
  return (
    <main className="layout" style={{ gridTemplateColumns: "1fr" }}>
      <section className="feed">
        <h1 className="page-heading">
          Personal quests
          <small>Multi-step adventures. Check off steps as you go.</small>
        </h1>
        <QuestManager quests={quests} />
      </section>
    </main>
  );
}
