import type { ReadingStats } from "@siftleaf/shared";

export interface StatsDashboardProps {
  stats: ReadingStats;
}

function formatDuration(seconds: number): string {
  if (seconds > 0 && seconds < 60) {
    return `${seconds}s`;
  }
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export function StatsDashboard({ stats }: StatsDashboardProps) {
  const cards = [
    { label: "今日閱讀", value: formatDuration(stats.todaySeconds) },
    { label: "本週閱讀", value: formatDuration(stats.weekSeconds) },
    { label: "本月閱讀", value: formatDuration(stats.monthSeconds) },
    { label: "累計閱讀", value: formatDuration(stats.totalSeconds) },
    { label: "已完讀書籍", value: `${stats.completedBooksCount} / ${stats.totalBooksCount}` },
  ];

  return (
    <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {cards.map((card) => (
        <div
          key={card.label}
          className="p-4 border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            borderRadius: "var(--radius-md)",
          }}
        >
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {card.label}
          </p>
          <p className="text-lg font-semibold mt-1" style={{ color: "var(--text-primary)" }}>
            {card.value}
          </p>
        </div>
      ))}
    </section>
  );
}
