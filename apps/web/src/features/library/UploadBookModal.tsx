import { useRef, useState, type ChangeEvent, type FormEvent } from "react";

export interface UploadBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (payload: { file: File; title: string; author: string }) => Promise<void> | void;
}

export function UploadBookModal({ isOpen, onClose, onUpload }: UploadBookModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setError(null);
    if (file && !title) {
      setTitle(file.name.replace(/\.(epub|pdf)$/i, ""));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError("請先選擇一個 .epub 或 .pdf 檔案");
      return;
    }
    setSubmitting(true);
    try {
      await onUpload({
        file: selectedFile,
        title: title.trim() || selectedFile.name.replace(/\.(epub|pdf)$/i, ""),
        author: author.trim(),
      });
      setSelectedFile(null);
      setTitle("");
      setAuthor("");
      setError(null);
      onClose();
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
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md p-6 border space-y-4"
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
          className="p-5 border border-dashed text-center space-y-2"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-strong)",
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
              : "支援單檔 ≤ 100MB 之 EPUB 與 PDF"}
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
        </div>

        {error && (
          <p className="text-xs" style={{ color: "var(--status-danger)" }}>
            {error}
          </p>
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
