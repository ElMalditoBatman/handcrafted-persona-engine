import Link from "next/link";
import { postDatesInMonth } from "@/lib/db";
import { monthName, todayStr } from "@/lib/dates";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

export default function Calendar({ year, month }: { year: number; month: number }) {
  const datesWithPosts = postDatesInMonth(year, month);
  const today = todayStr();

  const firstDow = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };
  const fmt = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="calendar">
      <div className="calendar-head">
        <Link href={`/?m=${fmt(prev.y, prev.m)}`} aria-label="Previous month">
          ‹
        </Link>
        <span className="month-label">
          {monthName(month)} {year}
        </span>
        <Link href={`/?m=${fmt(next.y, next.m)}`} aria-label="Next month">
          ›
        </Link>
      </div>
      <div className="calendar-grid">
        {DOW.map((d, i) => (
          <span key={i} className="dow">
            {d}
          </span>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <span key={i} />;
          const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const cls = `cal-day${datesWithPosts.has(dateStr) ? " has-post" : ""}${
            dateStr === today ? " today" : ""
          }`;
          return datesWithPosts.has(dateStr) ? (
            <Link key={i} href={`/day/${dateStr}`} className={cls}>
              {day}
            </Link>
          ) : (
            <span key={i} className={cls}>
              {day}
            </span>
          );
        })}
      </div>
    </div>
  );
}
