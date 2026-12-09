import { useMemo, useState } from "react";
import { BOOK_STATUSES, type Book, type BookStatus } from "@siftleaf/shared";

export interface LibraryViewProps {
  books: Book[];
  onOpenBook: (bookId: string) => void;
  onChangeStatus: (bookId: string, status: BookStatus) => void;
  onDeleteBook?: (bookId: string) => void;
}

const STATUS_LABELS: Record<BookStatus, string> = {
  inbox: "Inbox",
  later: "Later",
  archive: "Archive",
};

export function LibraryView({ books, onOpenBook, onChangeStatus, onDeleteBook }: LibraryViewProps) {
  const [activeStatus, setActiveStatus] = useState<BookStatus>("inbox");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const map: Record<BookStatus, number> = { inbox: 0, later: 0, archive: 0 };
    for (const b of books) {
      map[b.status] += 1;
    }
    return map;
  }, [books]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books.filter((b) => {
      if (b.status !== activeStatus) return false;
      if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [books, activeStatus, query]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="flex gap-2">
          {BOOK_STATUSES.map((status) => (
            <button
              key={status}
              role="tab"
              aria-selected={activeStatus === status}
              type="button"
              onClick={() => setActiveStatus(status)}
              className="px-3 py-1.5 text-sm font-medium border cursor-pointer"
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
          目前 {STATUS_LABELS[activeStatus]} 分類沒有書籍。
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((book) => (
            <li
              key={book.id}
              className="flex flex-wrap items-center justify-between gap-4 p-4 border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <button
                type="button"
                onClick={() => onOpenBook(book.id)}
                className="text-left flex-1 cursor-pointer"
              >
                <div className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                  {book.title}
                </div>
                <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                  {book.author || "Unknown"} · {book.format.toUpperCase()} ·{" "}
                  {Math.round(book.progressPercent)}%
                </div>
              </button>

              <div className="flex flex-wrap gap-2">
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
                {onDeleteBook && (
                  <button
                    type="button"
                    onClick={() => onDeleteBook(book.id)}
                    className="px-2.5 py-1 text-xs border cursor-pointer"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--status-danger)",
                    }}
                  >
                    刪除
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
