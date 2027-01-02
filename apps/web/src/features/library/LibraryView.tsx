import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { BOOK_STATUSES, type Book, type BookFormat, type BookStatus } from "@siftleaf/shared";
import { apiUrl } from "../../lib/api";

export interface BookMetadataPatch {
  title: string;
  author: string;
  area: string;
  tags: string[];
}

export interface LibraryViewProps {
  books: Book[];
  onOpenBook: (bookId: string) => void;
  onChangeStatus: (bookId: string, status: BookStatus) => void;
  onEditBook?: (bookId: string, patch: BookMetadataPatch) => void;
  onToggleStar?: (bookId: string, isStarred: boolean) => void;
  onSetBookProgress?: (bookId: string, progressPercent: number, lastLocation: string) => void;
  onDeleteBook?: (bookId: string) => void;
  onUploadClick?: () => void;
  onDropFiles?: (files: File[]) => void;
  presetAreas?: readonly string[];
  presetTags?: readonly string[];
}

type LibraryFilter = BookStatus | "all";
type FormatFilter = BookFormat | "all";
type SortKey = "recent" | "progress" | "title";

const STATUS_LABELS: Record<LibraryFilter, string> = {
  inbox: "Inbox",
  later: "Later",
  archive: "Archive",
  all: "全部",
};

const FILTER_TABS: readonly LibraryFilter[] = [...BOOK_STATUSES, "all"];

function parseTagsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[,，]/)) {
    const cleaned = part.trim().replace(/^#+/, "");
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
  }
  return result;
}

export function LibraryView({
  books,
  onOpenBook,
  onChangeStatus,
  onEditBook,
  onToggleStar,
  onSetBookProgress,
  onDeleteBook,
  onUploadClick,
  onDropFiles,
  presetAreas = [],
  presetTags = [],
}: LibraryViewProps) {
  const dragDepthRef = useRef(0);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [activeStatus, setActiveStatus] = useState<LibraryFilter>("inbox");
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all");
  const [starredOnly, setStarredOnly] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("recent");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [menuOpenBookId, setMenuOpenBookId] = useState<string | null>(null);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editTags, setEditTags] = useState("");

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const b of books) {
      for (const tag of b.tags) {
        if (tag.trim()) set.add(tag.trim());
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b, "zh-Hant"));
  }, [books]);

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
      if (formatFilter !== "all" && b.format !== formatFilter) return false;
      if (starredOnly && !b.isStarred) return false;
      if (activeTag && !b.tags.includes(activeTag)) return false;
      if (
        q &&
        !b.title.toLowerCase().includes(q) &&
        !b.author.toLowerCase().includes(q) &&
        !(b.area ?? "").toLowerCase().includes(q) &&
        !b.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const starDiff = Number(Boolean(b.isStarred)) - Number(Boolean(a.isStarred));
      if (starDiff !== 0) return starDiff;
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
  }, [books, activeStatus, formatFilter, starredOnly, activeTag, query, sortBy]);

  useEffect(() => {
    if (!menuOpenBookId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpenBookId(null);
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpenBookId]);

  const startEditing = (book: Book) => {
    setConfirmDeleteId(null);
    setMenuOpenBookId(null);
    setEditingBookId(book.id);
    setEditTitle(book.title);
    setEditAuthor(book.author);
    setEditArea(book.area ?? "");
    setEditTags(book.tags.join(", "));
  };

  const renderMoreMenu = (book: Book, pct: number, isShelf: boolean) => {
    const isMenuOpen = menuOpenBookId === book.id;
    const isConfirmingDelete = confirmDeleteId === book.id;
    const hasMenuItems = Boolean(onEditBook || onSetBookProgress || onDeleteBook);
    if (!hasMenuItems) return null;

    return (
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={`更多操作 ${book.title}`}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          onClick={() => {
            setConfirmDeleteId(null);
            setMenuOpenBookId((prev) => (prev === book.id ? null : book.id));
          }}
          className="px-2 py-1 text-xs border cursor-pointer leading-none"
          style={{
            borderRadius: "var(--radius-sm)",
            borderColor: isMenuOpen ? "var(--accent-primary)" : "var(--border-subtle)",
            backgroundColor: isMenuOpen ? "var(--accent-subtle)" : "transparent",
            color: isMenuOpen ? "var(--accent-primary)" : "var(--text-secondary)",
          }}
        >
          ⋯
        </button>

        {isMenuOpen && (
          <div
            role="menu"
            aria-label={`${book.title} 操作選單`}
            className="absolute right-0 top-full mt-1 z-30 w-36 py-1 border shadow-lg text-xs"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              borderRadius: "var(--radius-md)",
            }}
          >
            {onEditBook && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (editingBookId === book.id && !isShelf) {
                    setEditingBookId(null);
                    setMenuOpenBookId(null);
                  } else {
                    if (isShelf) setViewMode("list");
                    startEditing(book);
                  }
                }}
                className="w-full text-left px-3 py-1.5 cursor-pointer hover:opacity-80"
                style={{ color: "var(--text-primary)" }}
              >
                {editingBookId === book.id && !isShelf ? "收合編輯" : "編輯資訊"}
              </button>
            )}
            {onSetBookProgress && pct < 100 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpenBookId(null);
                  onSetBookProgress(book.id, 100, book.lastLocation || "manual:completed");
                }}
                className="w-full text-left px-3 py-1.5 cursor-pointer hover:opacity-80"
                style={{ color: "var(--text-primary)" }}
              >
                標記已讀完
              </button>
            )}
            {onSetBookProgress && pct > 0 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpenBookId(null);
                  onSetBookProgress(book.id, 0, "");
                }}
                className="w-full text-left px-3 py-1.5 cursor-pointer hover:opacity-80"
                style={{ color: "var(--text-primary)" }}
              >
                重設進度
              </button>
            )}
            {onDeleteBook && (
              <div className="mt-1 pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                {isConfirmingDelete ? (
                  <div className="px-2 py-1 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setMenuOpenBookId(null);
                        onDeleteBook(book.id);
                      }}
                      className="flex-1 px-2 py-1 text-[11px] font-medium cursor-pointer"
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
                      className="px-2 py-1 text-[11px] border cursor-pointer"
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
                    role="menuitem"
                    onClick={() => setConfirmDeleteId(book.id)}
                    className="w-full text-left px-3 py-1.5 cursor-pointer hover:opacity-80"
                    style={{ color: "var(--status-danger)" }}
                  >
                    刪除
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const handleSectionDragEnter = (e: DragEvent<HTMLElement>) => {
    if (!onDropFiles) return;
    const types = Array.from(e.dataTransfer?.types ?? []);
    if (types.length > 0 && !types.includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleSectionDragOver = (e: DragEvent<HTMLElement>) => {
    if (!onDropFiles) return;
    const types = Array.from(e.dataTransfer?.types ?? []);
    if (types.length > 0 && !types.includes("Files")) return;
    e.preventDefault();
  };

  const handleSectionDragLeave = (e: DragEvent<HTMLElement>) => {
    if (!onDropFiles) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFiles(false);
    }
  };

  const handleSectionDrop = (e: DragEvent<HTMLElement>) => {
    if (!onDropFiles) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length > 0) {
      onDropFiles(files);
    }
  };

  return (
    <section
      data-testid="library-drop-section"
      onDragEnter={handleSectionDragEnter}
      onDragOver={handleSectionDragOver}
      onDragLeave={handleSectionDragLeave}
      onDrop={handleSectionDrop}
      className="relative space-y-4"
    >
      {menuOpenBookId && (
        <div
          className="fixed inset-0 z-20"
          aria-hidden="true"
          onClick={() => {
            setMenuOpenBookId(null);
            setConfirmDeleteId(null);
          }}
        />
      )}
      {isDraggingFiles && (
        <div
          data-testid="library-drop-overlay"
          className="absolute inset-0 z-20 flex items-center justify-center border-2 border-dashed pointer-events-none"
          style={{
            backgroundColor: "var(--accent-subtle)",
            borderColor: "var(--accent-primary)",
            borderRadius: "var(--radius-md)",
            color: "var(--accent-primary)",
          }}
        >
          <p className="text-sm font-medium">放開以上傳 EPUB / PDF 書籍</p>
        </div>
      )}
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
          <button
            type="button"
            aria-pressed={starredOnly}
            onClick={() => setStarredOnly((v) => !v)}
            className="px-2.5 py-1.5 text-xs border cursor-pointer transition-colors"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: starredOnly ? "var(--accent-primary)" : "var(--border-subtle)",
              backgroundColor: starredOnly ? "var(--accent-subtle)" : "var(--bg-subtle)",
              color: starredOnly ? "var(--accent-primary)" : "var(--text-secondary)",
            }}
          >
            ★ 僅看星號
          </button>

          <select
            aria-label="格式篩選"
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as FormatFilter)}
            className="px-2.5 py-1.5 text-xs border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="all">全部格式</option>
            <option value="epub">EPUB</option>
            <option value="pdf">PDF</option>
          </select>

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

          <div
            className="inline-flex border overflow-hidden"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
            role="group"
            aria-label="書庫檢視切換"
          >
            {(
              [
                ["list", "清單"],
                ["grid", "書架"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
                className="px-2.5 py-1.5 text-xs cursor-pointer"
                style={{
                  backgroundColor: viewMode === mode ? "var(--accent-subtle)" : "var(--bg-subtle)",
                  color: viewMode === mode ? "var(--accent-primary)" : "var(--text-secondary)",
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            type="search"
            aria-label="搜尋書庫"
            placeholder="搜尋書名、作者或標籤..."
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

      {allTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="標籤篩選">
          <span className="text-xs mr-1" style={{ color: "var(--text-muted)" }}>
            標籤：
          </span>
          {activeTag && (
            <button
              type="button"
              onClick={() => setActiveTag(null)}
              className="px-2 py-0.5 text-xs border cursor-pointer"
              style={{
                borderRadius: "9999px",
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              全部標籤
            </button>
          )}
          {allTags.map((tag) => {
            const selected = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveTag(selected ? null : tag)}
                className="px-2.5 py-0.5 text-xs border cursor-pointer transition-colors"
                style={{
                  borderRadius: "9999px",
                  borderColor: selected ? "var(--accent-primary)" : "var(--border-subtle)",
                  backgroundColor: selected ? "var(--accent-subtle)" : "var(--bg-surface)",
                  color: selected ? "var(--accent-primary)" : "var(--text-secondary)",
                }}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      )}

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
            {query.trim() || activeTag || formatFilter !== "all"
              ? "找不到符合目前篩選條件的書籍。"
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
      ) : viewMode === "grid" ? (
        <ul
          data-testid="library-grid"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4"
        >
          {filtered.map((book) => {
            const pct = Math.max(0, Math.min(100, Math.round(book.progressPercent)));
            return (
              <li
                key={book.id}
                className="relative border flex flex-col justify-between"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-md)",
                }}
              >
                <button
                  type="button"
                  onClick={() => onOpenBook(book.id)}
                  className="text-left flex-1 flex flex-col cursor-pointer"
                >
                  <div
                    className="aspect-[3/4] w-full flex items-center justify-center overflow-hidden border-b"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      borderTopLeftRadius: "var(--radius-md)",
                      borderTopRightRadius: "var(--radius-md)",
                    }}
                  >
                    {book.hasCover ? (
                      <img
                        src={apiUrl(`/api/books/${book.id}/cover`)}
                        alt={`${book.title} 封面`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="p-3 text-center space-y-1">
                        <span
                          className="text-[10px] font-semibold uppercase"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {book.format}
                        </span>
                        <p
                          className="text-xs font-medium line-clamp-3"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {book.title}
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="p-3 space-y-1">
                    <div
                      className="text-xs font-semibold line-clamp-2"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {book.title}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {book.author || "Unknown"} · {pct}%
                    </div>
                  </div>
                </button>
                <div
                  className="px-2.5 py-2 border-t flex items-center justify-between gap-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <select
                    aria-label={`變更狀態 ${book.title}`}
                    value={book.status}
                    onChange={(e) => onChangeStatus(book.id, e.target.value as BookStatus)}
                    className="px-1.5 py-0.5 text-[11px] border cursor-pointer min-w-0"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <option value="inbox">Inbox</option>
                    <option value="later">Later</option>
                    <option value="archive">Archive</option>
                  </select>
                  <div className="inline-flex items-center gap-1 shrink-0">
                    {onToggleStar && (
                      <button
                        type="button"
                        aria-label={
                          book.isStarred ? `取消星號 ${book.title}` : `加入星號 ${book.title}`
                        }
                        aria-pressed={Boolean(book.isStarred)}
                        onClick={() => onToggleStar(book.id, !book.isStarred)}
                        className="px-1.5 py-0.5 text-xs border cursor-pointer leading-none"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: book.isStarred
                            ? "var(--accent-primary)"
                            : "var(--border-subtle)",
                          backgroundColor: book.isStarred ? "var(--accent-subtle)" : "transparent",
                          color: book.isStarred ? "var(--accent-primary)" : "var(--text-muted)",
                        }}
                      >
                        {book.isStarred ? "★" : "☆"}
                      </button>
                    )}
                    {renderMoreMenu(book, pct, true)}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((book) => {
            const pct = Math.max(0, Math.min(100, Math.round(book.progressPercent)));
            const isEditing = editingBookId === book.id;
            return (
              <li
                key={book.id}
                className="p-4 border transition-colors space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: isEditing ? "var(--accent-primary)" : "var(--border-subtle)",
                  borderRadius: "var(--radius-md)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book.id)}
                    className="text-left flex-1 min-w-[200px] cursor-pointer flex items-center gap-3"
                  >
                    {book.hasCover && (
                      <img
                        src={apiUrl(`/api/books/${book.id}/cover`)}
                        alt={`${book.title} 封面`}
                        className="w-10 h-14 object-cover shrink-0 border"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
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
                        {book.area && (
                          <span
                            className="px-1.5 py-0.5 text-[10px] border shrink-0"
                            style={{
                              borderRadius: "var(--radius-sm)",
                              backgroundColor: "var(--accent-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--accent-primary)",
                            }}
                          >
                            {book.area}
                          </span>
                        )}
                      </div>
                      <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                        {book.author || "Unknown"} · {pct}%
                      </div>
                      {book.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {book.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 text-[10px]"
                              style={{
                                borderRadius: "9999px",
                                backgroundColor: "var(--bg-subtle)",
                                color: "var(--text-muted)",
                              }}
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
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
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onToggleStar && (
                      <button
                        type="button"
                        aria-label={
                          book.isStarred ? `取消星號 ${book.title}` : `加入星號 ${book.title}`
                        }
                        aria-pressed={Boolean(book.isStarred)}
                        onClick={() => onToggleStar(book.id, !book.isStarred)}
                        className="px-2 py-1 text-xs border cursor-pointer leading-none"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: book.isStarred
                            ? "var(--accent-primary)"
                            : "var(--border-subtle)",
                          backgroundColor: book.isStarred ? "var(--accent-subtle)" : "transparent",
                          color: book.isStarred ? "var(--accent-primary)" : "var(--text-muted)",
                        }}
                      >
                        {book.isStarred ? "★" : "☆"}
                      </button>
                    )}
                    <select
                      aria-label={`變更狀態 ${book.title}`}
                      value={book.status}
                      onChange={(e) => onChangeStatus(book.id, e.target.value as BookStatus)}
                      className="px-2 py-1 text-xs border cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--bg-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <option value="inbox">Inbox</option>
                      <option value="later">Later</option>
                      <option value="archive">Archive</option>
                    </select>
                    {renderMoreMenu(book, pct, false)}
                  </div>
                </div>

                {isEditing && onEditBook && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onEditBook(book.id, {
                        title: editTitle.trim() || book.title,
                        author: editAuthor.trim(),
                        area: editArea.trim(),
                        tags: parseTagsInput(editTags),
                      });
                      setEditingBookId(null);
                    }}
                    className="pt-3 border-t grid grid-cols-1 sm:grid-cols-2 gap-3"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <label className="space-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                      <span>書名</span>
                      <input
                        aria-label="編輯書名"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          backgroundColor: "var(--bg-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </label>
                    <label className="space-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                      <span>作者</span>
                      <input
                        aria-label="編輯作者"
                        value={editAuthor}
                        onChange={(e) => setEditAuthor(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          backgroundColor: "var(--bg-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </label>
                    <div className="space-y-1.5">
                      <label
                        className="block space-y-1 text-xs"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <span>領域 (Area)</span>
                        <input
                          aria-label="編輯領域"
                          value={editArea}
                          onChange={(e) => setEditArea(e.target.value)}
                          placeholder="例：Finance & Trading"
                          className="w-full px-2.5 py-1.5 text-sm border"
                          style={{
                            borderRadius: "var(--radius-sm)",
                            backgroundColor: "var(--bg-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        />
                      </label>
                      {presetAreas.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {presetAreas.map((preset) => {
                            const selected = editArea.trim() === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                aria-label={`套用領域 ${preset}`}
                                onClick={() => setEditArea(selected ? "" : preset)}
                                className="px-2 py-0.5 text-[11px] border cursor-pointer"
                                style={{
                                  borderRadius: "var(--radius-sm)",
                                  borderColor: selected
                                    ? "var(--accent-primary)"
                                    : "var(--border-subtle)",
                                  backgroundColor: selected
                                    ? "var(--accent-subtle)"
                                    : "var(--bg-subtle)",
                                  color: selected
                                    ? "var(--accent-primary)"
                                    : "var(--text-secondary)",
                                }}
                              >
                                {preset}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <label
                        className="block space-y-1 text-xs"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <span>標籤（以逗號分隔）</span>
                        <input
                          aria-label="編輯標籤"
                          value={editTags}
                          onChange={(e) => setEditTags(e.target.value)}
                          placeholder="例：quant, trading, notes"
                          className="w-full px-2.5 py-1.5 text-sm border"
                          style={{
                            borderRadius: "var(--radius-sm)",
                            backgroundColor: "var(--bg-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        />
                      </label>
                      {presetTags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {presetTags.map((preset) => {
                            const parsed = parseTagsInput(editTags);
                            const selected = parsed.includes(preset);
                            return (
                              <button
                                key={preset}
                                type="button"
                                aria-label={`切換標籤 ${preset}`}
                                onClick={() => {
                                  const next = selected
                                    ? parsed.filter((t) => t !== preset)
                                    : [...parsed, preset];
                                  setEditTags(next.join(", "));
                                }}
                                className="px-2 py-0.5 text-[11px] border cursor-pointer"
                                style={{
                                  borderRadius: "9999px",
                                  borderColor: selected
                                    ? "var(--accent-primary)"
                                    : "var(--border-subtle)",
                                  backgroundColor: selected
                                    ? "var(--accent-subtle)"
                                    : "var(--bg-subtle)",
                                  color: selected
                                    ? "var(--accent-primary)"
                                    : "var(--text-secondary)",
                                }}
                              >
                                {selected ? `✓ #${preset}` : `+ #${preset}`}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="sm:col-span-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingBookId(null)}
                        className="px-3 py-1.5 text-xs border cursor-pointer"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        取消
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-medium cursor-pointer"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--accent-contrast)",
                        }}
                      >
                        儲存
                      </button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
