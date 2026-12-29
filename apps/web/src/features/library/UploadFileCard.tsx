import type { DuplicateMatch, UploadQueueItem } from "./uploadQueue";

export interface UploadFileCardProps {
  item: UploadQueueItem;
  duplicate: DuplicateMatch | null;
  submitting: boolean;
  mode: "single" | "batch";
  onRemove: (id: string) => void;
  onTitleChange?: (id: string, title: string) => void;
}

export function UploadFileCard({
  item,
  duplicate,
  submitting,
  mode,
  onRemove,
  onTitleChange,
}: UploadFileCardProps) {
  const isBlocked = item.status === "invalid" || Boolean(duplicate);
  const sizeKb = Math.max(1, Math.round(item.file.size / 1024));
  const labelText =
    mode === "single"
      ? `已選擇：${item.file.name} (${sizeKb} KB)`
      : `${item.file.name} (${sizeKb} KB)`;

  const showProgressBar =
    mode === "batch"
      ? item.status === "uploading" || item.status === "success"
      : item.status === "uploading";

  return (
    <div
      className="p-2.5 border space-y-1.5"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor:
          item.status === "error" || isBlocked ? "var(--status-danger)" : "var(--border-subtle)",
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
            {labelText}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {duplicate && (
            <span
              title={`與書庫「${duplicate.bookTitle}」重複`}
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
          {!duplicate && (mode === "batch" || item.status === "error") && (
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
              {(item.status === "error" || item.status === "invalid") && (item.error ?? "失敗")}
            </span>
          )}
          {!submitting && item.status !== "success" && (
            <button
              type="button"
              aria-label={`移除 ${item.file.name}`}
              onClick={() => onRemove(item.id)}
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

      {mode === "batch" && item.status !== "invalid" && onTitleChange && (
        <input
          type="text"
          aria-label={`書名：${item.file.name}`}
          value={item.title}
          disabled={submitting || item.status === "success"}
          onChange={(e) => onTitleChange(item.id, e.target.value)}
          className="w-full px-2 py-1 text-xs border disabled:opacity-60"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
            borderRadius: "var(--radius-sm)",
            color: "var(--text-primary)",
          }}
        />
      )}

      {showProgressBar && (
        <div
          role="progressbar"
          aria-label={mode === "batch" ? `上傳進度：${item.file.name}` : "上傳進度"}
          aria-valuenow={item.progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          className={`${mode === "batch" ? "h-1" : "h-1.5"} w-full overflow-hidden`}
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
    </div>
  );
}
