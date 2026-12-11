import { useEffect, useMemo, useState } from "react";
import {
  renderAtomicCardMarkdown,
  renderBookNoteMarkdown,
  type AtomicCardDraft,
  type ExportAnnotationItem,
  type HighlightColorDefinition,
} from "@siftleaf/shared";
import type { ExportTemplateItem } from "../settings/ExportTemplatesPanel";

export type ExportRequestPayload =
  | { mode: "book_note"; groupBy: "chapter" | "color"; templateId?: string }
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
  templates?: readonly ExportTemplateItem[];
  onExport: (payload: ExportRequestPayload) => void;
  onClose?: () => void;
}

interface EditableCardItem {
  card: AtomicCardDraft;
  included: boolean;
}

function parseCardTags(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,，]/)) {
    const cleaned = part.trim().replace(/^#+/, "");
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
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
  templates = [],
  onExport,
  onClose,
}: ObsidianExportModalProps) {
  const bookNoteTemplates = useMemo(
    () => templates.filter((t) => t.mode === "book_note"),
    [templates],
  );
  const defaultTemplate = useMemo(
    () => bookNoteTemplates.find((t) => t.isDefault) ?? null,
    [bookNoteTemplates],
  );

  const [mode, setMode] = useState<"book_note" | "atomic_card">("book_note");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(defaultTemplate?.id ?? "");
  const [groupBy, setGroupBy] = useState<"chapter" | "color">(
    defaultTemplate?.groupBy ?? "chapter",
  );
  const [draftCards, setDraftCards] = useState<EditableCardItem[]>(() =>
    atomicCards.map((card) => ({ card: { ...card, tags: [...card.tags] }, included: true })),
  );
  const [selectedCardIdx, setSelectedCardIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDraftCards(
      atomicCards.map((card) => ({ card: { ...card, tags: [...card.tags] }, included: true })),
    );
    setSelectedCardIdx(0);
  }, [atomicCards]);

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

  const activeTemplate = useMemo(
    () => bookNoteTemplates.find((t) => t.id === selectedTemplateId) ?? null,
    [bookNoteTemplates, selectedTemplateId],
  );

  const activeDraft = draftCards[selectedCardIdx] ?? draftCards[0] ?? null;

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
        customTemplate: activeTemplate?.templateBody,
      });
    }
    return activeDraft ? renderAtomicCardMarkdown(activeDraft.card) : "_尚未生成原子卡片草稿_";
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
    activeTemplate,
    activeDraft,
  ]);

  const includedCardCount = useMemo(
    () => draftCards.filter((d) => d.included).length,
    [draftCards],
  );

  const updateSelectedCard = (updater: (card: AtomicCardDraft) => AtomicCardDraft) => {
    setDraftCards((prev) =>
      prev.map((item, idx) =>
        idx === selectedCardIdx ? { ...item, card: updater(item.card) } : item,
      ),
    );
  };

  const toggleCardIncluded = (idx: number) => {
    setDraftCards((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, included: !item.included } : item)),
    );
  };

  const handleExportClick = () => {
    if (mode === "book_note") {
      if (selectedTemplateId) {
        onExport({ mode: "book_note", groupBy, templateId: selectedTemplateId });
      } else {
        onExport({ mode: "book_note", groupBy });
      }
    } else {
      onExport({
        mode: "atomic_card",
        cards: draftCards.filter((d) => d.included).map((d) => d.card),
      });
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
      className="w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 border space-y-4 shadow-lg"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        borderRadius: "var(--radius-lg)",
        color: "var(--text-primary)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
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
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span style={{ color: "var(--text-secondary)" }}>分組方式：</span>
            <button
              type="button"
              onClick={() => setGroupBy("chapter")}
              className="px-2.5 py-1 border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor:
                  groupBy === "chapter" ? "var(--accent-primary)" : "var(--border-subtle)",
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

          {bookNoteTemplates.length > 0 && (
            <label className="inline-flex items-center gap-2">
              <span style={{ color: "var(--text-secondary)" }}>範本：</span>
              <select
                aria-label="匯出範本"
                value={selectedTemplateId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedTemplateId(id);
                  const found = bookNoteTemplates.find((t) => t.id === id);
                  if (found) setGroupBy(found.groupBy);
                }}
                className="px-2.5 py-1 text-xs border cursor-pointer"
                style={{
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">系統預設範本</option>
                {bookNoteTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                    {tpl.isDefault ? " (預設)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {draftCards.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {draftCards.map((item, idx) => (
                <div
                  key={`${idx}-${item.card.title}`}
                  className="inline-flex items-center gap-1.5 px-2 py-1 text-xs border"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    borderColor:
                      selectedCardIdx === idx ? "var(--accent-primary)" : "var(--border-subtle)",
                    backgroundColor:
                      selectedCardIdx === idx ? "var(--accent-subtle)" : "var(--bg-surface)",
                    opacity: item.included ? 1 : 0.55,
                  }}
                >
                  <input
                    type="checkbox"
                    aria-label={`包含卡片 ${item.card.title}`}
                    checked={item.included}
                    onChange={() => toggleCardIncluded(idx)}
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedCardIdx(idx)}
                    className="cursor-pointer"
                    style={{
                      color:
                        selectedCardIdx === idx ? "var(--accent-primary)" : "var(--text-primary)",
                    }}
                  >
                    {item.card.title || `卡片 ${idx + 1}`}
                  </button>
                </div>
              ))}
              <span className="text-xs ml-auto" style={{ color: "var(--text-muted)" }}>
                已勾選 {includedCardCount} / {draftCards.length} 張
              </span>
            </div>
          )}

          {activeDraft && (
            <div
              className="p-3 border grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <label className="space-y-1" style={{ color: "var(--text-secondary)" }}>
                <span>卡片標題</span>
                <input
                  aria-label="卡片標題"
                  value={activeDraft.card.title}
                  onChange={(e) => updateSelectedCard((c) => ({ ...c, title: e.target.value }))}
                  className="w-full px-2 py-1 text-xs border"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </label>
              <label className="space-y-1" style={{ color: "var(--text-secondary)" }}>
                <span>標籤（逗號分隔）</span>
                <input
                  aria-label="卡片標籤"
                  value={activeDraft.card.tags.join(", ")}
                  onChange={(e) =>
                    updateSelectedCard((c) => ({ ...c, tags: parseCardTags(e.target.value) }))
                  }
                  className="w-full px-2 py-1 text-xs border"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </label>
              <label className="sm:col-span-2 space-y-1" style={{ color: "var(--text-secondary)" }}>
                <span>核心觀點</span>
                <textarea
                  aria-label="核心觀點"
                  rows={2}
                  value={activeDraft.card.coreInsight}
                  onChange={(e) =>
                    updateSelectedCard((c) => ({ ...c, coreInsight: e.target.value }))
                  }
                  className="w-full px-2 py-1 text-xs border"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </label>
            </div>
          )}
        </div>
      )}

      <pre
        data-testid="obsidian-live-preview"
        className="p-4 border text-xs overflow-auto max-h-80 whitespace-pre-wrap"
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
          disabled={mode === "atomic_card" && includedCardCount === 0}
          onClick={handleExportClick}
          className="px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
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
