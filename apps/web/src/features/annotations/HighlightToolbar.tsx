import { useState, type FormEvent } from "react";
import type { HighlightColorDefinition, HighlightColorKey } from "@siftleaf/shared";

export interface HighlightToolbarProps {
  palette: readonly HighlightColorDefinition[];
  selectedText: string;
  onSelectColor: (colorKey: HighlightColorKey) => void;
  onAskAi: (mode: "explain" | "translate" | "ask", text: string, question?: string) => void;
}

export function HighlightToolbar({
  palette,
  selectedText,
  onSelectColor,
  onAskAi,
}: HighlightToolbarProps) {
  const [askOpen, setAskOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const ordered = [...palette].sort((a, b) => a.order - b.order);

  const handleSubmitQuestion = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    onAskAi("ask", selectedText, trimmed);
    setQuestion("");
    setAskOpen(false);
  };

  return (
    <div
      role="toolbar"
      aria-label="劃線與 AI 工具列"
      className="flex flex-col gap-1.5 px-2.5 py-1.5 border w-max max-w-[calc(100vw-24px)]"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <div className="inline-flex items-center gap-1.5 flex-nowrap">
        {ordered.map((item) => (
          <button
            key={item.key}
            type="button"
            title={item.label}
            aria-label={item.label}
            onClick={() => onSelectColor(item.key)}
            className="w-5 h-5 rounded-full border shrink-0 cursor-pointer"
            style={{
              backgroundColor: `var(--hl-${item.key}-edge)`,
              borderColor: "var(--border-subtle)",
            }}
          />
        ))}

        <span
          className="w-px h-4 mx-1 shrink-0"
          style={{ backgroundColor: "var(--border-subtle)" }}
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={() => onAskAi("explain", selectedText)}
          className="px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            color: "var(--accent-primary)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          AI 解釋
        </button>

        <button
          type="button"
          onClick={() => onAskAi("translate", selectedText)}
          className="px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            color: "var(--text-primary)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          翻譯
        </button>

        <button
          type="button"
          onClick={() => setAskOpen((v) => !v)}
          className="px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            color: askOpen ? "var(--accent-primary)" : "var(--text-primary)",
            backgroundColor: askOpen ? "var(--accent-subtle)" : "transparent",
            borderRadius: "var(--radius-sm)",
          }}
        >
          提問
        </button>
      </div>

      {askOpen && (
        <form
          onSubmit={handleSubmitQuestion}
          className="flex items-center gap-1.5 pt-1 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <input
            type="text"
            aria-label="輸入自訂 AI 提問"
            placeholder="針對這段文字提問..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            autoFocus
            className="flex-1 min-w-[180px] px-2 py-1 text-xs border"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
              borderRadius: "var(--radius-sm)",
            }}
          />
          <button
            type="submit"
            className="px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--accent-contrast)",
              borderRadius: "var(--radius-sm)",
            }}
          >
            送出
          </button>
        </form>
      )}
    </div>
  );
}
