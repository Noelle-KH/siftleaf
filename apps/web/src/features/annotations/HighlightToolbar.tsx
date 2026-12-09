import type { HighlightColorDefinition, HighlightColorKey } from "@siftleaf/shared";

export interface HighlightToolbarProps {
  palette: readonly HighlightColorDefinition[];
  selectedText: string;
  onSelectColor: (colorKey: HighlightColorKey) => void;
  onAskAi: (mode: "explain" | "translate" | "ask", text: string) => void;
}

export function HighlightToolbar({
  palette,
  selectedText,
  onSelectColor,
  onAskAi,
}: HighlightToolbarProps) {
  const ordered = [...palette].sort((a, b) => a.order - b.order);

  return (
    <div
      role="toolbar"
      aria-label="劃線與 AI 工具列"
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        borderRadius: "var(--radius-md)",
      }}
    >
      {ordered.map((item) => (
        <button
          key={item.key}
          type="button"
          title={item.label}
          aria-label={item.label}
          onClick={() => onSelectColor(item.key)}
          className="w-5 h-5 rounded-full border cursor-pointer"
          style={{
            backgroundColor: `var(--hl-${item.key}-edge)`,
            borderColor: "var(--border-subtle)",
          }}
        />
      ))}

      <span
        className="w-px h-4 mx-1"
        style={{ backgroundColor: "var(--border-subtle)" }}
        aria-hidden="true"
      />

      <button
        type="button"
        onClick={() => onAskAi("explain", selectedText)}
        className="px-2 py-0.5 text-xs font-medium cursor-pointer"
        style={{
          color: "var(--accent-primary)",
          borderRadius: "var(--radius-sm)",
        }}
      >
        AI 解釋
      </button>
    </div>
  );
}
