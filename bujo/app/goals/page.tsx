import GoalManager from "@/components/GoalManager";
import { listGoals } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function GoalsPage() {
  const goals = listGoals();
  return (
    <main className="layout" style={{ gridTemplateColumns: "1fr" }}>
      <section className="feed">
        <h1 className="page-heading">
          Goals
          <small>Measurable targets with progress. They complete themselves when you hit the number.</small>
        </h1>
        <GoalManager goals={goals} />
      </section>
    </main>
  );
}
