import { useMemo, useState } from "react";
import type { BookFormat, HighlightColorDefinition, HighlightColorKey } from "@siftleaf/shared";
import { apiUrl } from "../../lib/api";

export interface GlobalNoteItem {
  id: string;
  bookId: string;
  bookTitle: string;
  bookFormat: BookFormat;
  type: "highlight" | "pdf_crop";
  colorKey: HighlightColorKey;
  chapterTitle: string | null;
  location: string;
  textQuote: string | null;
  noteMarkdown: string | null;
  createdAt: string;
}

export interface GlobalNotesViewProps {
  notes: readonly GlobalNoteItem[];
  palette: readonly HighlightColorDefinition[];
  onJumpToNote: (bookId: string, location: string) => void;
}

export function GlobalNotesView({ notes, palette, onJumpToNote }: GlobalNotesViewProps) {
  const [query, setQuery] = useState("");
  const [colorFilter, setColorFilter] = useState<HighlightColorKey | "all">("all");

  const orderedPalette = useMemo(() => [...palette].sort((a, b) => a.order - b.order), [palette]);

  const labelByKey = useMemo(() => {
    const map = new Map<HighlightColorKey, string>();
    for (const p of palette) map.set(p.key, p.label);
    return map;
  }, [palette]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (colorFilter !== "all" && n.colorKey !== colorFilter) return false;
      if (
        q &&
        !(n.textQuote ?? "").toLowerCase().includes(q) &&
        !(n.noteMarkdown ?? "").toLowerCase().includes(q) &&
        !(n.chapterTitle ?? "").toLowerCase().includes(q) &&
        !n.bookTitle.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [notes, query, colorFilter]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">跨書全域筆記庫</h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
            跨所有書籍即時檢索劃線、截圖與心得，點擊即可開書跳轉原文位置。
          </p>
        </div>

        <input
          type="search"
          aria-label="搜尋全域筆記"
          placeholder="搜尋書名、劃線或心得..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="px-3 py-1.5 text-sm border min-w-[240px]"
          style={{
            borderRadius: "var(--radius-sm)",
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setColorFilter("all")}
          className="px-2.5 py-1 text-xs border cursor-pointer"
          style={{
            borderRadius: "var(--radius-sm)",
            borderColor: colorFilter === "all" ? "var(--accent-primary)" : "var(--border-subtle)",
            backgroundColor: colorFilter === "all" ? "var(--accent-subtle)" : "var(--bg-surface)",
            color: colorFilter === "all" ? "var(--accent-primary)" : "var(--text-secondary)",
          }}
        >
          全部 ({notes.length})
        </button>
        {orderedPalette.map((item) => {
          const count = notes.filter((n) => n.colorKey === item.key).length;
          const active = colorFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setColorFilter(item.key)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: active ? "var(--accent-primary)" : "var(--border-subtle)",
                backgroundColor: active ? "var(--accent-subtle)" : "var(--bg-surface)",
                color: active ? "var(--accent-primary)" : "var(--text-secondary)",
              }}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: `var(--hl-${item.key}-edge)` }}
                aria-hidden="true"
              />
              {item.label} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div
          className="p-8 border text-center text-sm"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            borderRadius: "var(--radius-md)",
            color: "var(--text-muted)",
          }}
        >
          {query.trim() || colorFilter !== "all"
            ? "找不到符合目前條件的跨書筆記。"
            : "尚未建立任何劃線或截圖筆記，開啟書籍劃線後會自動彙整於此。"}
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((note) => (
            <li
              key={note.id}
              className="p-4 border space-y-2.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                borderLeftWidth: "3px",
                borderLeftColor: `var(--hl-${note.colorKey}-edge)`,
                borderRadius: "var(--radius-md)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                    {note.bookTitle}
                  </span>
                  <span
                    className="px-1.5 py-0.5 text-[10px] font-semibold uppercase border"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {note.bookFormat.toUpperCase()}
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>
                    {note.chapterTitle ?? note.location}
                  </span>
                  <span
                    className="px-1.5 py-0.5 text-[10px]"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: `var(--hl-${note.colorKey}-bg)`,
                      color: "var(--text-primary)",
                    }}
                  >
                    {labelByKey.get(note.colorKey) ?? note.colorKey}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onJumpToNote(note.bookId, note.location)}
                  className="px-2.5 py-1 text-xs font-medium border cursor-pointer"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    borderColor: "var(--accent-primary)",
                    backgroundColor: "var(--accent-subtle)",
                    color: "var(--accent-primary)",
                  }}
                >
                  前往閱讀
                </button>
              </div>

              {note.type === "pdf_crop" ? (
                <img
                  src={apiUrl(`/api/annotations/${note.id}/image`)}
                  alt={note.chapterTitle ?? "PDF 截圖"}
                  className="max-h-48 w-auto border"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              ) : (
                note.textQuote && (
                  <blockquote
                    className="text-sm pl-3 border-l-2"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {note.textQuote}
                  </blockquote>
                )
              )}

              {note.noteMarkdown && (
                <p
                  className="text-xs whitespace-pre-wrap"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {note.noteMarkdown}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
