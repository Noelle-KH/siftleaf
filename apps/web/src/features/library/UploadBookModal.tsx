import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { extractEpubMetadata } from "../reader/epubParser";

export interface UploadBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (payload: {
    file: File;
    title: string;
    author: string;
    area?: string;
    tags?: string[];
    cover?: Blob;
    totalPages?: number;
  }) => Promise<string | void> | string | void;
  onOpenBook?: (bookId: string) => void;
  presetAreas?: readonly string[];
  presetTags?: readonly string[];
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

export function UploadBookModal({
  isOpen,
  onClose,
  onUpload,
  onOpenBook,
  presetAreas = [],
  presetTags = [],
}: UploadBookModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeFileRef = useRef<File | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [area, setArea] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [coverBlob, setCoverBlob] = useState<Blob | null>(null);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [openImmediately, setOpenImmediately] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const applySelectedFile = (file: File | null) => {
    activeFileRef.current = file;
    setSelectedFile(file);
    setCoverBlob(null);
    setTotalPages(null);
    setError(null);
    if (!file) return;
    if (!title) {
      setTitle(file.name.replace(/\.(epub|pdf)$/i, ""));
    }
    if (file.name.toLowerCase().endsWith(".epub") && typeof file.arrayBuffer === "function") {
      void (async () => {
        try {
          const meta = await extractEpubMetadata(await file.arrayBuffer());
          if (activeFileRef.current !== file) return;
          if (meta.title) setTitle(meta.title);
          if (meta.author) setAuthor(meta.author);
          if (meta.coverBlob) setCoverBlob(meta.coverBlob);
        } catch {
          // Ignore malformed EPUB metadata preview; backend still validates upload
        }
      })();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    applySelectedFile(e.target.files?.[0] ?? null);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0] ?? null;
    if (file) {
      applySelectedFile(file);
    }
  };

  const currentTags = parseTagsInput(tagsInput);

  const togglePresetTag = (tag: string) => {
    const next = currentTags.includes(tag)
      ? currentTags.filter((t) => t !== tag)
      : [...currentTags, tag];
    setTagsInput(next.join(", "));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError("請先選擇一個 .epub 或 .pdf 檔案");
      return;
    }
    setSubmitting(true);
    try {
      const cleanedArea = area.trim();
      const cleanedTags = parseTagsInput(tagsInput);
      const createdId = await onUpload({
        file: selectedFile,
        title: title.trim() || selectedFile.name.replace(/\.(epub|pdf)$/i, ""),
        author: author.trim(),
        ...(cleanedArea ? { area: cleanedArea } : {}),
        ...(cleanedTags.length > 0 ? { tags: cleanedTags } : {}),
        ...(coverBlob ? { cover: coverBlob } : {}),
        ...(totalPages ? { totalPages } : {}),
      });
      const shouldOpen = openImmediately && typeof createdId === "string" && createdId.length > 0;
      activeFileRef.current = null;
      setSelectedFile(null);
      setTitle("");
      setAuthor("");
      setArea("");
      setTagsInput("");
      setCoverBlob(null);
      setTotalPages(null);
      setError(null);
      onClose();
      if (shouldOpen) {
        onOpenBook?.(createdId);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="上傳書籍"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto p-6 border space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-lg)",
          color: "var(--text-primary)",
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">上傳 EPUB / PDF 書籍</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉上傳彈窗"
            className="text-xs px-2 py-1 border cursor-pointer"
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
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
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
            aria-label="選擇 EPUB 或 PDF 檔案"
            accept=".epub,.pdf"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium border cursor-pointer"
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
            {selectedFile
              ? `已選擇：${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
              : "拖曳檔案至此處，或點擊選擇（單檔 ≤ 100MB）"}
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs" style={{ color: "var(--text-secondary)" }}>
            書名
            <input
              type="text"
              aria-label="書名"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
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

          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: "var(--text-secondary)" }}>
              領域 Area（選填）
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
              標籤（選填，以逗號分隔）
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

        {onOpenBook && (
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
            onClick={onClose}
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
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--accent-contrast)",
              borderRadius: "var(--radius-sm)",
            }}
          >
            {submitting ? "上傳中..." : "確認上傳"}
          </button>
        </div>
      </form>
    </div>
  );
}
