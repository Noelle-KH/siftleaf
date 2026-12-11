import { useEffect, useMemo, useState } from "react";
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
  onClose?: () => void;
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
  onClose,
}: ObsidianExportModalProps) {
  const [mode, setMode] = useState<"book_note" | "atomic_card">("book_note");
  const [groupBy, setGroupBy] = useState<"chapter" | "color">("chapter");
  const [selectedCardIdx, setSelectedCardIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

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

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard?.writeText(previewMarkdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors in non-secure contexts
    }
  };

  const content = (
    <section
      role="dialog"
      aria-modal={onClose ? "true" : undefined}
      aria-label="Obsidian 匯出"
      className="w-full max-w-3xl p-6 border space-y-4 shadow-lg"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        borderRadius: "var(--radius-lg)",
        color: "var(--text-primary)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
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
                borderColor:
                  mode === "book_note" ? "var(--accent-primary)" : "var(--border-subtle)",
                backgroundColor:
                  mode === "book_note" ? "var(--accent-subtle)" : "var(--bg-surface)",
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

        {onClose && (
          <button
            type="button"
            aria-label="關閉匯出視窗"
            onClick={onClose}
            className="px-2.5 py-1 text-xs border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            關閉
          </button>
        )}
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
              backgroundColor: groupBy === "chapter" ? "var(--accent-subtle)" : "transparent",
              color: groupBy === "chapter" ? "var(--accent-primary)" : "var(--text-primary)",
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
              backgroundColor: groupBy === "color" ? "var(--accent-subtle)" : "transparent",
              color: groupBy === "color" ? "var(--accent-primary)" : "var(--text-primary)",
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
        className="p-4 border text-xs overflow-auto max-h-96 whitespace-pre-wrap"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-md)",
          fontFamily: "var(--font-mono)",
        }}
      >
        {previewMarkdown}
      </pre>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => void handleCopyMarkdown()}
          className="px-3.5 py-2 text-xs font-medium border cursor-pointer"
          style={{
            borderRadius: "var(--radius-sm)",
            borderColor: "var(--border-strong)",
            backgroundColor: "var(--bg-surface)",
            color: "var(--text-primary)",
          }}
        >
          {copied ? "已複製 ✓" : "複製 Markdown"}
        </button>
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

  if (onClose) {
    return (
      <div
        data-testid="obsidian-export-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {content}
      </div>
    );
  }

  return content;
}
