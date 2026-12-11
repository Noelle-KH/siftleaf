import type { AiUsageStats, ReadingStats } from "@siftleaf/shared";

export interface StatsDashboardProps {
  stats: ReadingStats;
  aiUsage?: AiUsageStats | null;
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

export function StatsDashboard({ stats, aiUsage }: StatsDashboardProps) {
  const cards = [
    { label: "今日閱讀", value: formatDuration(stats.todaySeconds) },
    { label: "本週閱讀", value: formatDuration(stats.weekSeconds) },
    { label: "本月閱讀", value: formatDuration(stats.monthSeconds) },
    { label: "累計閱讀", value: formatDuration(stats.totalSeconds) },
    { label: "已完讀書籍", value: `${stats.completedBooksCount} / ${stats.totalBooksCount}` },
  ];

  const aiCards = aiUsage
    ? [
        {
          label: "今日 Tokens",
          value: (aiUsage.todayPromptTokens + aiUsage.todayCompletionTokens).toLocaleString(
            "en-US",
          ),
          sub: `輸入 ${aiUsage.todayPromptTokens.toLocaleString("en-US")} · 輸出 ${aiUsage.todayCompletionTokens.toLocaleString("en-US")}`,
        },
        {
          label: "本月 Tokens",
          value: (aiUsage.monthPromptTokens + aiUsage.monthCompletionTokens).toLocaleString(
            "en-US",
          ),
          sub: `輸入 ${aiUsage.monthPromptTokens.toLocaleString("en-US")} · 輸出 ${aiUsage.monthCompletionTokens.toLocaleString("en-US")}`,
        },
        {
          label: "累計 Tokens",
          value: (aiUsage.totalPromptTokens + aiUsage.totalCompletionTokens).toLocaleString(
            "en-US",
          ),
          sub: `輸入 ${aiUsage.totalPromptTokens.toLocaleString("en-US")} · 輸出 ${aiUsage.totalCompletionTokens.toLocaleString("en-US")}`,
        },
        {
          label: "累計 AI 請求",
          value: `${aiUsage.totalRequests} 次`,
          sub: "BYOK 自備金鑰用量紀錄",
        },
      ]
    : null;

  return (
    <div className="space-y-6">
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

      {aiCards && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            BYOK AI 用量統計
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {aiCards.map((card) => (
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
                <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>
                  {card.sub}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
