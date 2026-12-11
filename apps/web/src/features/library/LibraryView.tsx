import { useMemo, useState } from "react";
import { BOOK_STATUSES, type Book, type BookStatus } from "@siftleaf/shared";

export interface LibraryViewProps {
  books: Book[];
  onOpenBook: (bookId: string) => void;
  onChangeStatus: (bookId: string, status: BookStatus) => void;
  onDeleteBook?: (bookId: string) => void;
  onUploadClick?: () => void;
}

type LibraryFilter = BookStatus | "all";
type SortKey = "recent" | "progress" | "title";

const STATUS_LABELS: Record<LibraryFilter, string> = {
  inbox: "Inbox",
  later: "Later",
  archive: "Archive",
  all: "全部",
};

const FILTER_TABS: readonly LibraryFilter[] = [...BOOK_STATUSES, "all"];

export function LibraryView({
  books,
  onOpenBook,
  onChangeStatus,
  onDeleteBook,
  onUploadClick,
}: LibraryViewProps) {
  const [activeStatus, setActiveStatus] = useState<LibraryFilter>("inbox");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("recent");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<LibraryFilter, number> = {
      inbox: 0,
      later: 0,
      archive: 0,
      all: books.length,
    };
    for (const b of books) {
      map[b.status] += 1;
    }
    return map;
  }, [books]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = books.filter((b) => {
      if (activeStatus !== "all" && b.status !== activeStatus) return false;
      if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "title") {
        return a.title.localeCompare(b.title, "zh-Hant");
      }
      if (sortBy === "progress") {
        return b.progressPercent - a.progressPercent;
      }
      const timeA = Date.parse(a.lastReadAt ?? a.createdAt) || 0;
      const timeB = Date.parse(b.lastReadAt ?? b.createdAt) || 0;
      return timeB - timeA;
    });
  }, [books, activeStatus, query, sortBy]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="flex flex-wrap gap-2">
          {FILTER_TABS.map((status) => (
            <button
              key={status}
              role="tab"
              aria-selected={activeStatus === status}
              type="button"
              onClick={() => setActiveStatus(status)}
              className="px-3 py-1.5 text-sm font-medium border cursor-pointer transition-colors"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor:
                  activeStatus === status ? "var(--accent-primary)" : "var(--border-subtle)",
                backgroundColor:
                  activeStatus === status ? "var(--accent-subtle)" : "var(--bg-surface)",
                color: activeStatus === status ? "var(--accent-primary)" : "var(--text-secondary)",
              }}
            >
              {STATUS_LABELS[status]} ({counts[status]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="排序方式"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="px-2.5 py-1.5 text-xs border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="recent">最近閱讀</option>
            <option value="progress">閱讀進度</option>
            <option value="title">書名 A→Z</option>
          </select>

          <input
            type="search"
            aria-label="搜尋書庫"
            placeholder="搜尋書名或作者..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="px-3 py-1.5 text-sm border"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div
          className="p-8 border text-center text-sm space-y-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            borderRadius: "var(--radius-md)",
            color: "var(--text-muted)",
          }}
        >
          <p>
            {query.trim()
              ? `找不到符合「${query.trim()}」的書籍。`
              : `目前 ${STATUS_LABELS[activeStatus]} 分類沒有書籍。`}
          </p>
          {books.length === 0 && onUploadClick && (
            <button
              type="button"
              onClick={onUploadClick}
              className="px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-contrast)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              + 上傳第一本書
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((book) => {
            const pct = Math.max(0, Math.min(100, Math.round(book.progressPercent)));
            const isConfirmingDelete = confirmDeleteId === book.id;
            return (
              <li
                key={book.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4 border transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-md)",
                }}
              >
                <button
                  type="button"
                  onClick={() => onOpenBook(book.id)}
                  className="text-left flex-1 min-w-[200px] cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="text-sm font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {book.title}
                    </span>
                    <span
                      className="px-1.5 py-0.5 text-[10px] font-semibold uppercase border shrink-0"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--bg-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {book.format.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    {book.author || "Unknown"} · {pct}%
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${book.title} 閱讀進度`}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1.5 w-full max-w-xs overflow-hidden"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderRadius: "9999px",
                    }}
                  >
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: "var(--accent-primary)",
                      }}
                    />
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {book.status !== "inbox" && (
                    <button
                      type="button"
                      onClick={() => onChangeStatus(book.id, "inbox")}
                      className="px-2.5 py-1 text-xs border cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      移回 Inbox
                    </button>
                  )}
                  {book.status !== "later" && (
                    <button
                      type="button"
                      onClick={() => onChangeStatus(book.id, "later")}
                      className="px-2.5 py-1 text-xs border cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      移至稍後
                    </button>
                  )}
                  {book.status !== "archive" && (
                    <button
                      type="button"
                      onClick={() => onChangeStatus(book.id, "archive")}
                      className="px-2.5 py-1 text-xs border cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      封存
                    </button>
                  )}
                  {onDeleteBook &&
                    (isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteBook(book.id);
                          }}
                          className="px-2.5 py-1 text-xs font-medium cursor-pointer"
                          style={{
                            borderRadius: "var(--radius-sm)",
                            backgroundColor: "var(--status-danger)",
                            color: "var(--accent-contrast)",
                          }}
                        >
                          確認刪除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-xs border cursor-pointer"
                          style={{
                            borderRadius: "var(--radius-sm)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(book.id)}
                        className="px-2.5 py-1 text-xs border cursor-pointer"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--status-danger)",
                        }}
                      >
                        刪除
                      </button>
                    ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
