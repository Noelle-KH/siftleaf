import { useMemo, useState, type ReactNode } from "react";
import { searchBookChapters, type BookChapterContent, type BookFormat } from "@siftleaf/shared";
import { useReaderShortcuts } from "./useReaderShortcuts";

export interface ReaderShellProps {
  title: string;
  format: BookFormat;
  chapters: readonly BookChapterContent[];
  rightPanel?: ReactNode;
}

export function ReaderShell({ title, format, chapters, rightPanel }: ReaderShellProps) {
  // Focus Mode by default: both sidebars collapsed
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [readingMode, setReadingMode] = useState<"paginated" | "scrolled">("paginated");
  const [activeChapterId, setActiveChapterId] = useState<string>(chapters[0]?.id ?? "");
  const [searchQuery, setSearchQuery] = useState("");

  const focusMode = !leftOpen && !rightOpen;

  const shortcutHandlers = useMemo(
    () => ({
      onToggleLeftSidebar: () => setLeftOpen((prev) => !prev),
      onToggleRightSidebar: () => setRightOpen((prev) => !prev),
      onToggleFocusMode: () => {
        if (leftOpen || rightOpen) {
          setLeftOpen(false);
          setRightOpen(false);
        } else {
          setLeftOpen(true);
        }
      },
      onToggleCropMode: format === "pdf" ? () => setCropMode((prev) => !prev) : undefined,
      onToggleCheatsheet: () => setCheatsheetOpen((prev) => !prev),
    }),
    [leftOpen, rightOpen, format],
  );

  useReaderShortcuts(shortcutHandlers);

  const searchHits = useMemo(
    () => searchBookChapters(chapters, searchQuery),
    [chapters, searchQuery],
  );

  const activeChapter = chapters.find((c) => c.id === activeChapterId) ?? chapters[0] ?? null;

  return (
    <div
      data-testid="reader-shell"
      data-focus-mode={String(focusMode)}
      data-crop-mode={String(cropMode)}
      data-reading-mode={readingMode}
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      <header
        className="flex items-center justify-between px-4 py-2.5 border-b text-sm"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            className="px-2 py-1 text-xs border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            目錄 [
          </button>
          <span className="font-medium truncate max-w-xs">{title}</span>
        </div>

        <div className="flex items-center gap-2">
          {format === "epub" && (
            <button
              type="button"
              onClick={() => setReadingMode((m) => (m === "paginated" ? "scrolled" : "paginated"))}
              className="px-2 py-1 text-xs border cursor-pointer"
              style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
            >
              {readingMode === "paginated" ? "連續捲動" : "分頁模式"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className="px-2 py-1 text-xs border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            筆記 ]
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {leftOpen && (
          <aside
            data-testid="left-sidebar"
            className="w-72 border-r p-4 space-y-4 overflow-y-auto"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <input
              type="search"
              aria-label="書內全文搜尋"
              placeholder="搜尋本書內容..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />

            {searchQuery.trim() ? (
              <ul className="space-y-1.5">
                {searchHits.map((hit, idx) => (
                  <li key={`${hit.chapterId}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => setActiveChapterId(hit.chapterId)}
                      className="w-full text-left p-2 text-xs border cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-elevated)",
                      }}
                    >
                      <div className="font-medium">{hit.chapterTitle}</div>
                      <div style={{ color: "var(--text-secondary)" }}>{hit.snippet}</div>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="space-y-1">
                {chapters.map((ch) => (
                  <li key={ch.id}>
                    <button
                      type="button"
                      onClick={() => setActiveChapterId(ch.id)}
                      className="w-full text-left px-2 py-1.5 text-xs cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        backgroundColor:
                          ch.id === activeChapter?.id ? "var(--accent-subtle)" : "transparent",
                        color:
                          ch.id === activeChapter?.id
                            ? "var(--accent-primary)"
                            : "var(--text-primary)",
                      }}
                    >
                      {ch.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}

        <main className="flex-1 p-8 max-w-3xl mx-auto">
          {activeChapter && (
            <article>
              <h1 data-testid="active-chapter" className="text-xl font-semibold mb-4">
                {activeChapter.title}
              </h1>
              <p className="leading-relaxed">{activeChapter.text}</p>
            </article>
          )}
        </main>

        {rightOpen && (
          <aside
            data-testid="right-sidebar"
            className="w-90 border-l p-4 overflow-y-auto"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {rightPanel ?? (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                劃線筆記與 AI 助手
              </p>
            )}
          </aside>
        )}
      </div>

      {cheatsheetOpen && (
        <div
          role="dialog"
          aria-label="快捷鍵速查表"
          className="fixed inset-0 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.35)" }}
        >
          <div
            className="w-full max-w-sm p-5 border space-y-2 text-xs"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              borderRadius: "var(--radius-lg)",
            }}
          >
            <h2 className="text-sm font-semibold">快捷鍵速查表</h2>
            <p>[ / ]：切換左側欄／右側欄</p>
            <p>F：切換極致專注模式</p>
            <p>S：PDF 區域截圖模式</p>
            <p>?：顯示／隱藏此速查表</p>
          </div>
        </div>
      )}
    </div>
  );
}
