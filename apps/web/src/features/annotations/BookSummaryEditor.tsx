import { useEffect, useState } from "react";

export interface BookSummaryEditorProps {
  initialArea: string;
  initialSummary: string;
  onSave: (payload: { area: string; summaryMarkdown: string }) => void;
}

export function BookSummaryEditor({ initialArea, initialSummary, onSave }: BookSummaryEditorProps) {
  const [area, setArea] = useState(initialArea);
  const [summaryMarkdown, setSummaryMarkdown] = useState(initialSummary);

  useEffect(() => {
    setArea(initialArea);
  }, [initialArea]);

  useEffect(() => {
    setSummaryMarkdown(initialSummary);
  }, [initialSummary]);

  return (
    <section
      className="space-y-3 p-4 border"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <div>
        <label
          htmlFor="book-area-input"
          className="block text-xs font-medium mb-1"
          style={{ color: "var(--text-secondary)" }}
        >
          知識領域
        </label>
        <input
          id="book-area-input"
          aria-label="知識領域"
          type="text"
          value={area}
          onChange={(e) => setArea(e.target.value)}
          placeholder="例如：Finance & Trading"
          className="w-full px-2.5 py-1.5 text-sm border"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
            borderRadius: "var(--radius-sm)",
          }}
        />
      </div>

      <div>
        <label
          htmlFor="book-summary-textarea"
          className="block text-xs font-medium mb-1"
          style={{ color: "var(--text-secondary)" }}
        >
          整書讀後總結
        </label>
        <textarea
          id="book-summary-textarea"
          aria-label="整書讀後總結"
          rows={5}
          value={summaryMarkdown}
          onChange={(e) => setSummaryMarkdown(e.target.value)}
          className="w-full px-2.5 py-1.5 text-sm border"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
            borderRadius: "var(--radius-sm)",
            fontFamily: "var(--font-mono)",
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => onSave({ area: area.trim(), summaryMarkdown })}
        className="px-3 py-1.5 text-xs font-medium cursor-pointer"
        style={{
          backgroundColor: "var(--accent-primary)",
          color: "var(--accent-contrast)",
          borderRadius: "var(--radius-sm)",
        }}
      >
        儲存總結
      </button>
    </section>
  );
}
