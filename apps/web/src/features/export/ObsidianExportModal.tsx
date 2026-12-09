import { useMemo, useState } from "react";
import {
  renderAtomicCardMarkdown,
  renderBookNoteMarkdown,
  type AtomicCardDraft,
  type ExportAnnotationItem,
  type HighlightColorDefinition,
} from "@siftleaf/shared";

export type ExportRequestPayload =
  | { mode: "book_note"; groupBy: "chapter" | "color" }
  | { mode: "atomic_card"; cards: AtomicCardDraft[] };

export interface ObsidianExportModalProps {
  bookTitle: string;
  author: string;
  area: string | null;
  tags: readonly string[];
  progressPercent: number;
  summaryMarkdown: string | null;
  palette: readonly HighlightColorDefinition[];
  annotations: readonly ExportAnnotationItem[];
  atomicCards: readonly AtomicCardDraft[];
  onExport: (payload: ExportRequestPayload) => void;
}

export function ObsidianExportModal({
  bookTitle,
  author,
  area,
  tags,
  progressPercent,
  summaryMarkdown,
  palette,
  annotations,
  atomicCards,
  onExport,
}: ObsidianExportModalProps) {
  const [mode, setMode] = useState<"book_note" | "atomic_card">("book_note");
  const [groupBy, setGroupBy] = useState<"chapter" | "color">("chapter");
  const [selectedCardIdx, setSelectedCardIdx] = useState(0);

  const previewMarkdown = useMemo(() => {
    if (mode === "book_note") {
      return renderBookNoteMarkdown({
        title: bookTitle,
        author,
        area,
        tags,
        progressPercent,
        date: new Date().toISOString().slice(0, 10),
        summaryMarkdown,
        groupBy,
        palette,
        annotations,
      });
    }
    const card = atomicCards[selectedCardIdx] ?? atomicCards[0];
    return card ? renderAtomicCardMarkdown(card) : "_尚未生成原子卡片草稿_";
  }, [
    mode,
    bookTitle,
    author,
    area,
    tags,
    progressPercent,
    summaryMarkdown,
    groupBy,
    palette,
    annotations,
    atomicCards,
    selectedCardIdx,
  ]);

  const handleExportClick = () => {
    if (mode === "book_note") {
      onExport({ mode: "book_note", groupBy });
    } else {
      onExport({ mode: "atomic_card", cards: [...atomicCards] });
    }
  };

  return (
    <section
      role="dialog"
      aria-label="Obsidian 匯出"
      className="p-6 border space-y-4 max-w-2xl"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        borderRadius: "var(--radius-lg)",
      }}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">匯出至 Obsidian</h2>
        <div role="tablist" className="flex gap-2">
          <button
            role="tab"
            aria-selected={mode === "book_note"}
            type="button"
            onClick={() => setMode("book_note")}
            className="px-3 py-1 text-xs font-medium border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: mode === "book_note" ? "var(--accent-primary)" : "var(--border-subtle)",
              backgroundColor: mode === "book_note" ? "var(--accent-subtle)" : "var(--bg-surface)",
              color: mode === "book_note" ? "var(--accent-primary)" : "var(--text-secondary)",
            }}
          >
            形態 A：整書知識筆記
          </button>
          <button
            role="tab"
            aria-selected={mode === "atomic_card"}
            type="button"
            onClick={() => setMode("atomic_card")}
            className="px-3 py-1 text-xs font-medium border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor:
                mode === "atomic_card" ? "var(--accent-primary)" : "var(--border-subtle)",
              backgroundColor:
                mode === "atomic_card" ? "var(--accent-subtle)" : "var(--bg-surface)",
              color: mode === "atomic_card" ? "var(--accent-primary)" : "var(--text-secondary)",
            }}
          >
            形態 B：原子卡片批次
          </button>
        </div>
      </div>

      {mode === "book_note" ? (
        <div className="flex items-center gap-2 text-xs">
          <span style={{ color: "var(--text-secondary)" }}>分組方式：</span>
          <button
            type="button"
            onClick={() => setGroupBy("chapter")}
            className="px-2.5 py-1 border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: groupBy === "chapter" ? "var(--accent-primary)" : "var(--border-subtle)",
            }}
          >
            依章節順序
          </button>
          <button
            type="button"
            onClick={() => setGroupBy("color")}
            className="px-2.5 py-1 border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: groupBy === "color" ? "var(--accent-primary)" : "var(--border-subtle)",
            }}
          >
            依螢光筆語意
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {atomicCards.map((card, idx) => (
            <button
              key={card.title}
              type="button"
              onClick={() => setSelectedCardIdx(idx)}
              className="px-2.5 py-1 text-xs border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor:
                  selectedCardIdx === idx ? "var(--accent-primary)" : "var(--border-subtle)",
              }}
            >
              {card.title}
            </button>
          ))}
        </div>
      )}

      <pre
        data-testid="obsidian-live-preview"
        className="p-4 border text-xs overflow-auto max-h-72 whitespace-pre-wrap"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-md)",
          fontFamily: "var(--font-mono)",
        }}
      >
        {previewMarkdown}
      </pre>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleExportClick}
          className="px-4 py-2 text-xs font-medium cursor-pointer"
          style={{
            backgroundColor: "var(--accent-primary)",
            color: "var(--accent-contrast)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          匯出下載
        </button>
      </div>
    </section>
  );
}
