import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import type { Book } from "@siftleaf/shared";
import { extractEpubMetadata } from "../reader/epubParser";
import type { UploadBookPayload, UploadBookResult } from "./useBooks";
import {
  UPLOAD_CONCURRENCY,
  deriveTitleFromFilename,
  findExistingBookDuplicate,
  runWithConcurrency,
  validateQueuedFile,
  type DuplicateMatch,
  type UploadQueueItem,
} from "./uploadQueue";

export interface UploadBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (
    payload: UploadBookPayload,
  ) => Promise<UploadBookResult | string | void> | UploadBookResult | string | void;
  onOpenBook?: (bookId: string) => void;
  presetAreas?: readonly string[];
  presetTags?: readonly string[];
  existingBooks?: readonly Pick<Book, "id" | "title" | "fileSizeBytes" | "format">[];
  initialFiles?: readonly File[];
  onConsumeInitialFiles?: () => void;
}

function parseTagsInput(raw: string): string[] {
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

function normalizeUploadOutcome(
  raw: UploadBookResult | string | void,
): { ok: true; bookId?: string } | { ok: false; error: string } {
  if (raw && typeof raw === "object" && "ok" in raw) {
    return raw.ok ? { ok: true, bookId: raw.book?.id } : { ok: false, error: raw.error };
  }
  if (typeof raw === "string" && raw.length > 0) {
    return { ok: true, bookId: raw };
  }
  return { ok: true };
}

function nextQueueId(file: File, seq: number): string {
  return `${file.name}-${file.size}-${seq}`;
}

function extractDroppedFiles(dataTransfer: DataTransfer | null): File[] {
  if (!dataTransfer) return [];
  const direct = Array.from(dataTransfer.files ?? []);
  if (direct.length > 0) return direct;
  const fromItems: File[] = [];
  for (const item of Array.from(dataTransfer.items ?? [])) {
    if (item.kind === "file") {
      const f = item.getAsFile();
      if (f) fromItems.push(f);
    }
  }
  return fromItems;
}

export function UploadBookModal({
  isOpen,
  onClose,
  onUpload,
  onOpenBook,
  presetAreas = [],
  presetTags = [],
  existingBooks = [],
  initialFiles,
  onConsumeInitialFiles,
}: UploadBookModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queueRef = useRef<UploadQueueItem[]>([]);
  const existingBooksRef = useRef(existingBooks);
  const dragDepthRef = useRef(0);
  const seqRef = useRef(0);

  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [area, setArea] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [openImmediately, setOpenImmediately] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [batchCompleted, setBatchCompleted] = useState(false);

  queueRef.current = queue;
  existingBooksRef.current = existingBooks;

  const isBatchMode = queue.length > 1 || (queue.length === 1 && queue[0]?.status === "invalid");
  const singleItem = !isBatchMode && queue.length === 1 ? queue[0]! : null;

  const updateQueueItem = useCallback(
    (id: string, updater: (item: UploadQueueItem) => UploadQueueItem) => {
      setQueue((prev) => prev.map((item) => (item.id === id ? updater(item) : item)));
    },
    [],
  );

  const resetAll = useCallback(() => {
    setQueue([]);
    setArea("");
    setTagsInput("");
    setOpenImmediately(false);
    setError(null);
    setBatchCompleted(false);
  }, []);

  const handleResetAndClose = useCallback(() => {
    resetAll();
    onClose();
  }, [resetAll, onClose]);

  const addFiles = useCallback(
    (files: readonly File[]) => {
      if (files.length === 0) return;
      setError(null);
      setBatchCompleted(false);

      const addedItems: UploadQueueItem[] = [];
      const currentSnapshot = [...queueRef.current];

      for (const file of files) {
        seqRef.current += 1;
        const id = nextQueueId(file, seqRef.current);
        const validation = validateQueuedFile(file, currentSnapshot);
        const item: UploadQueueItem = validation.ok
          ? {
              id,
              file,
              format: validation.format,
              title: deriveTitleFromFilename(file.name),
              titleEdited: false,
              author: "",
              coverBlob: null,
              totalPages: null,
              status: "pending",
              progressPercent: 0,
              error: null,
            }
          : {
              id,
              file,
              format: null,
              title: deriveTitleFromFilename(file.name),
              titleEdited: false,
              author: "",
              coverBlob: null,
              totalPages: null,
              status: "invalid",
              progressPercent: 0,
              error: validation.error,
            };

        currentSnapshot.push(item);
        addedItems.push(item);
      }

      setQueue((prev) => [...prev, ...addedItems]);

      for (const item of addedItems) {
        if (
          item.status !== "invalid" &&
          item.format === "epub" &&
          typeof item.file.arrayBuffer === "function"
        ) {
          void (async () => {
            try {
              const meta = await extractEpubMetadata(await item.file.arrayBuffer());
              updateQueueItem(item.id, (cur) => ({
                ...cur,
                title: !cur.titleEdited && meta.title ? meta.title : cur.title,
                author: meta.author || cur.author,
                coverBlob: meta.coverBlob ?? cur.coverBlob,
              }));
            } catch {
              // Ignore malformed EPUB metadata preview; backend still validates upload
            }
          })();
        }
      }
    },
    [updateQueueItem],
  );

  useEffect(() => {
    if (!isOpen || !initialFiles || initialFiles.length === 0) return;
    addFiles(initialFiles);
    onConsumeInitialFiles?.();
  }, [isOpen, initialFiles, addFiles, onConsumeInitialFiles]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        e.preventDefault();
        handleResetAndClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, submitting, handleResetAndClose]);

  if (!isOpen) return null;

  const getDuplicateMatch = (item: UploadQueueItem): DuplicateMatch | null => {
    if (item.status === "invalid" || item.status === "success" || item.status === "uploading") {
      return null;
    }
    return findExistingBookDuplicate(
      {
        title: item.title,
        format: item.format,
        fileSizeBytes: item.file.size,
      },
      existingBooksRef.current,
    );
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    addFiles(selected);
    e.target.value = "";
  };

  const handleDragEnter = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    const dropped = extractDroppedFiles(e.dataTransfer);
    if (dropped.length > 0) {
      addFiles(dropped);
    }
  };

  const currentTags = parseTagsInput(tagsInput);

  const togglePresetTag = (tag: string) => {
    const next = currentTags.includes(tag)
      ? currentTags.filter((t) => t !== tag)
      : [...currentTags, tag];
    setTagsInput(next.join(", "));
  };

  const removeQueueItem = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const runUploads = async (onlyFailed: boolean) => {
    const targets = queueRef.current.filter((item) => {
      const isRetryOrPending = onlyFailed
        ? item.status === "error"
        : item.status === "pending" || item.status === "error";
      if (!isRetryOrPending) return false;
      return !getDuplicateMatch(item);
    });

    if (targets.length === 0) {
      if (queueRef.current.length === 0) {
        setError("請先選擇一個 .epub 或 .pdf 檔案");
      } else {
        setError("目前沒有可上傳的新書籍（無效或重複檔案已被阻擋）");
      }
      return;
    }

    setError(null);
    setBatchCompleted(false);
    setSubmitting(true);
    const wasBatch = isBatchMode;
    const cleanedArea = area.trim();
    const cleanedTags = parseTagsInput(tagsInput);
    let lastCreatedId: string | undefined;
    let failedCount = 0;

    try {
      await runWithConcurrency(targets, UPLOAD_CONCURRENCY, async (item) => {
        updateQueueItem(item.id, (cur) => ({
          ...cur,
          status: "uploading",
          progressPercent: 0,
          error: null,
        }));

        try {
          const outcome = normalizeUploadOutcome(
            await onUpload({
              file: item.file,
              title: item.title.trim() || deriveTitleFromFilename(item.file.name),
              author: item.author.trim(),
              ...(cleanedArea ? { area: cleanedArea } : {}),
              ...(cleanedTags.length > 0 ? { tags: cleanedTags } : {}),
              ...(item.coverBlob ? { cover: item.coverBlob } : {}),
              ...(item.totalPages ? { totalPages: item.totalPages } : {}),
              onProgress: (pct) => {
                updateQueueItem(item.id, (cur) => ({
                  ...cur,
                  progressPercent: pct,
                }));
              },
            }),
          );

          if (outcome.ok) {
            if (outcome.bookId) lastCreatedId = outcome.bookId;
            updateQueueItem(item.id, (cur) => ({
              ...cur,
              status: "success",
              progressPercent: 100,
              error: null,
            }));
          } else {
            failedCount += 1;
            updateQueueItem(item.id, (cur) => ({
              ...cur,
              status: "error",
              error: outcome.error,
            }));
          }
        } catch (err) {
          failedCount += 1;
          updateQueueItem(item.id, (cur) => ({
            ...cur,
            status: "error",
            error: err instanceof Error ? err.message : "上傳失敗",
          }));
        }
      });

      if (wasBatch) {
        setBatchCompleted(true);
      } else if (failedCount === 0) {
        const shouldOpen =
          openImmediately && typeof lastCreatedId === "string" && lastCreatedId.length > 0;
        resetAll();
        onClose();
        if (shouldOpen && lastCreatedId) {
          onOpenBook?.(lastCreatedId);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runUploads(false);
  };

  const eligibleCount = queue.filter(
    (item) => (item.status === "pending" || item.status === "error") && !getDuplicateMatch(item),
  ).length;
  const blockedDuplicateCount = queue.filter((item) => Boolean(getDuplicateMatch(item))).length;
  const failedItemsCount = queue.filter((item) => item.status === "error").length;
  const successItemsCount = queue.filter((item) => item.status === "success").length;

  const singleDuplicate = singleItem ? getDuplicateMatch(singleItem) : null;
  const showBatchDoneAction =
    isBatchMode && batchCompleted && !submitting && eligibleCount === 0 && failedItemsCount === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="上傳書籍"
      className="fixed inset-0 z-50 m-0 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={handleDrop}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) handleResetAndClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`w-full ${isBatchMode ? "max-w-xl" : "max-w-md"} max-h-[90vh] overflow-y-auto p-6 border space-y-4`}
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-lg)",
          color: "var(--text-primary)",
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {isBatchMode ? `批量上傳書籍（${queue.length} 個檔案）` : "上傳 EPUB / PDF 書籍"}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={handleResetAndClose}
            aria-label="關閉上傳彈窗"
            className="text-xs px-2 py-1 border cursor-pointer disabled:opacity-50"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            關閉
          </button>
        </div>

        <div
          data-testid="upload-dropzone"
          className="p-5 border border-dashed text-center space-y-2 transition-colors"
          style={{
            backgroundColor: isDragging ? "var(--accent-subtle)" : "var(--bg-surface)",
            borderColor: isDragging ? "var(--accent-primary)" : "var(--border-strong)",
            borderRadius: "var(--radius-md)",
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            aria-label="選擇 EPUB 或 PDF 檔案"
            accept=".epub,.pdf"
            onChange={handleFileChange}
            disabled={submitting}
            className="hidden"
          />
          <button
            type="button"
            disabled={submitting}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium border cursor-pointer disabled:opacity-50"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: "var(--accent-primary)",
              color: "var(--accent-primary)",
              backgroundColor: "var(--accent-subtle)",
            }}
          >
            選擇檔案（.epub / .pdf）
          </button>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            {queue.length > 0
              ? `已加入 ${queue.length} 個檔案，可繼續拖曳或選取以累加`
              : "拖曳單個或多個檔案至此處，或點擊選擇（單檔 ≤ 100MB）"}
          </p>
        </div>

        {!isBatchMode && (
          <div className="space-y-2">
            {singleItem && (
              <div
                className="p-2.5 border space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: singleDuplicate ? "var(--status-danger)" : "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="px-1.5 py-0.5 text-[10px] font-semibold uppercase border shrink-0"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {singleItem.format ?? "無效"}
                    </span>
                    <span className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                      {`已選擇：${singleItem.file.name} (${Math.max(1, Math.round(singleItem.file.size / 1024))} KB)`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {singleDuplicate && (
                      <span
                        title={`與書庫「${singleDuplicate.bookTitle}」重複`}
                        className="px-1.5 py-0.5 text-[10px] border"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: "var(--status-danger)",
                          color: "var(--status-danger)",
                        }}
                      >
                        重複書籍・已阻擋
                      </span>
                    )}
                    {!submitting && (
                      <button
                        type="button"
                        aria-label={`移除 ${singleItem.file.name}`}
                        onClick={() => removeQueueItem(singleItem.id)}
                        className="text-xs px-1.5 py-0.5 border cursor-pointer"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        移除
                      </button>
                    )}
                  </div>
                </div>

                {singleItem.status === "uploading" && (
                  <div className="space-y-1">
                    <div
                      className="flex justify-between text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span>上傳進度</span>
                      <span>{singleItem.progressPercent}%</span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={singleItem.progressPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-1.5 w-full overflow-hidden"
                      style={{ backgroundColor: "var(--bg-subtle)", borderRadius: "9999px" }}
                    >
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${singleItem.progressPercent}%`,
                          backgroundColor: "var(--accent-primary)",
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <label className="block text-xs" style={{ color: "var(--text-secondary)" }}>
              書名
              <input
                type="text"
                aria-label="書名"
                value={singleItem?.title ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!singleItem) return;
                  updateQueueItem(singleItem.id, (cur) => ({
                    ...cur,
                    title: val,
                    titleEdited: true,
                  }));
                }}
                placeholder="自動帶入檔名，可自行修改"
                className="mt-1 w-full px-2.5 py-1.5 text-sm border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                  color: "var(--text-primary)",
                }}
              />
            </label>

            <label className="block text-xs" style={{ color: "var(--text-secondary)" }}>
              作者（選填）
              <input
                type="text"
                aria-label="作者"
                value={singleItem?.author ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!singleItem) return;
                  updateQueueItem(singleItem.id, (cur) => ({ ...cur, author: val }));
                }}
                placeholder="例如：Ernest Chan"
                className="mt-1 w-full px-2.5 py-1.5 text-sm border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                  color: "var(--text-primary)",
                }}
              />
            </label>
          </div>
        )}

        {isBatchMode && (
          <div className="space-y-2">
            {batchCompleted && !submitting && (
              <div
                data-testid="batch-upload-summary"
                className="px-3 py-2 text-xs border"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor:
                    failedItemsCount > 0 ? "var(--status-danger)" : "var(--accent-primary)",
                  backgroundColor:
                    failedItemsCount > 0 ? "var(--bg-surface)" : "var(--accent-subtle)",
                  color: failedItemsCount > 0 ? "var(--status-danger)" : "var(--accent-primary)",
                }}
              >
                批量上傳完成：成功 {successItemsCount} 本，失敗 {failedItemsCount} 本
                {blockedDuplicateCount > 0 ? `，已阻擋重複 ${blockedDuplicateCount} 本` : ""}
              </div>
            )}

            <div
              className="flex items-center justify-between text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              <span>上傳佇列（{queue.length}）</span>
              {(successItemsCount > 0 || failedItemsCount > 0 || blockedDuplicateCount > 0) && (
                <span>
                  完成 {successItemsCount}・失敗 {failedItemsCount}
                  {blockedDuplicateCount > 0 ? `・重複阻擋 ${blockedDuplicateCount}` : ""}
                </span>
              )}
            </div>
            <ul data-testid="upload-queue-list" className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {queue.map((item) => {
                const dup = getDuplicateMatch(item);
                const isBlocked = item.status === "invalid" || Boolean(dup);

                return (
                  <li
                    key={item.id}
                    className="p-2.5 border space-y-1.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor:
                        item.status === "error" || isBlocked
                          ? "var(--status-danger)"
                          : "var(--border-subtle)",
                      borderRadius: "var(--radius-sm)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="px-1.5 py-0.5 text-[10px] font-semibold uppercase border shrink-0"
                          style={{
                            borderRadius: "var(--radius-sm)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {item.format ?? "無效"}
                        </span>
                        <span className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                          {item.file.name} ({Math.max(1, Math.round(item.file.size / 1024))} KB)
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {dup && (
                          <span
                            title={`與書庫「${dup.bookTitle}」重複`}
                            className="px-1.5 py-0.5 text-[10px] border"
                            style={{
                              borderRadius: "var(--radius-sm)",
                              borderColor: "var(--status-danger)",
                              color: "var(--status-danger)",
                            }}
                          >
                            重複書籍・已阻擋
                          </span>
                        )}
                        {!dup && (
                          <span
                            className="text-xs"
                            style={{
                              color:
                                item.status === "error" || item.status === "invalid"
                                  ? "var(--status-danger)"
                                  : item.status === "success"
                                    ? "var(--accent-primary)"
                                    : "var(--text-secondary)",
                            }}
                          >
                            {item.status === "pending" && "待上傳"}
                            {item.status === "uploading" && `${item.progressPercent}%`}
                            {item.status === "success" && "已完成"}
                            {(item.status === "error" || item.status === "invalid") &&
                              (item.error ?? "失敗")}
                          </span>
                        )}
                        {!submitting && item.status !== "success" && (
                          <button
                            type="button"
                            aria-label={`移除 ${item.file.name}`}
                            onClick={() => removeQueueItem(item.id)}
                            className="text-xs px-1.5 py-0.5 border cursor-pointer"
                            style={{
                              borderRadius: "var(--radius-sm)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            移除
                          </button>
                        )}
                      </div>
                    </div>

                    {item.status !== "invalid" && (
                      <input
                        type="text"
                        aria-label={`書名：${item.file.name}`}
                        value={item.title}
                        disabled={submitting || item.status === "success"}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateQueueItem(item.id, (cur) => ({
                            ...cur,
                            title: val,
                            titleEdited: true,
                          }));
                        }}
                        className="w-full px-2 py-1 text-xs border disabled:opacity-60"
                        style={{
                          backgroundColor: "var(--bg-subtle)",
                          borderColor: "var(--border-subtle)",
                          borderRadius: "var(--radius-sm)",
                          color: "var(--text-primary)",
                        }}
                      />
                    )}

                    {(item.status === "uploading" || item.status === "success") && (
                      <div
                        role="progressbar"
                        aria-label={`上傳進度：${item.file.name}`}
                        aria-valuenow={item.progressPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-1 w-full overflow-hidden"
                        style={{ backgroundColor: "var(--bg-subtle)", borderRadius: "9999px" }}
                      >
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${item.progressPercent}%`,
                            backgroundColor: "var(--accent-primary)",
                          }}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="space-y-2">
          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: "var(--text-secondary)" }}>
              {isBatchMode ? "共用領域 Area（選填，套用至整批）" : "領域 Area（選填）"}
              <input
                type="text"
                aria-label="領域"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="例如：Finance & Trading"
                className="mt-1 w-full px-2.5 py-1.5 text-sm border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                  color: "var(--text-primary)",
                }}
              />
            </label>
            {presetAreas.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {presetAreas.map((preset) => {
                  const selected = area.trim() === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setArea(selected ? "" : preset)}
                      className="px-2 py-0.5 text-xs border cursor-pointer transition-colors"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: selected ? "var(--accent-primary)" : "var(--border-subtle)",
                        backgroundColor: selected ? "var(--accent-subtle)" : "var(--bg-surface)",
                        color: selected ? "var(--accent-primary)" : "var(--text-secondary)",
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
            <label className="block text-xs" style={{ color: "var(--text-secondary)" }}>
              {isBatchMode ? "共用標籤（選填，套用至整批）" : "標籤（選填，以逗號分隔）"}
              <input
                type="text"
                aria-label="標籤"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="例如：quant, trading"
                className="mt-1 w-full px-2.5 py-1.5 text-sm border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                  color: "var(--text-primary)",
                }}
              />
            </label>
            {presetTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {presetTags.map((preset) => {
                  const selected = currentTags.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => togglePresetTag(preset)}
                      className="px-2 py-0.5 text-xs border cursor-pointer transition-colors"
                      style={{
                        borderRadius: "9999px",
                        borderColor: selected ? "var(--accent-primary)" : "var(--border-subtle)",
                        backgroundColor: selected ? "var(--accent-subtle)" : "var(--bg-surface)",
                        color: selected ? "var(--accent-primary)" : "var(--text-secondary)",
                      }}
                    >
                      {selected ? `✓ #${preset}` : `+ #${preset}`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {error && (
          <p className="text-xs" style={{ color: "var(--status-danger)" }}>
            {error}
          </p>
        )}

        {onOpenBook && !isBatchMode && (
          <label
            className="flex items-center gap-2 text-xs cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
          >
            <input
              type="checkbox"
              checked={openImmediately}
              onChange={(e) => setOpenImmediately(e.target.checked)}
            />
            上傳完成後立即開啟閱讀
          </label>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={handleResetAndClose}
            className="px-3 py-1.5 text-xs border cursor-pointer disabled:opacity-50"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {showBatchDoneAction ? "重設" : "取消"}
          </button>

          {isBatchMode && failedItemsCount > 0 && !submitting && (
            <button
              type="button"
              onClick={() => void runUploads(true)}
              className="px-3 py-1.5 text-xs font-medium border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: "var(--accent-primary)",
                color: "var(--accent-primary)",
                backgroundColor: "var(--accent-subtle)",
              }}
            >
              重試失敗項目 ({failedItemsCount})
            </button>
          )}

          {showBatchDoneAction ? (
            <button
              type="button"
              onClick={handleResetAndClose}
              className="px-4 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-contrast)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              完成並關閉
            </button>
          ) : (
            <button
              type="submit"
              disabled={
                submitting || Boolean(singleDuplicate) || (isBatchMode && eligibleCount === 0)
              }
              className="px-4 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-contrast)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              {submitting
                ? "上傳中..."
                : isBatchMode
                  ? eligibleCount > 0
                    ? `開始上傳 (${eligibleCount})`
                    : "沒有可上傳的新書籍"
                  : "確認上傳"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
