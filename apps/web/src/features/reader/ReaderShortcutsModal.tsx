export interface ReaderShortcutsModalProps {
  onClose: () => void;
}

/** Keyboard shortcuts cheatsheet dialog for ReaderShell. */
export function ReaderShortcutsModal({ onClose }: ReaderShortcutsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="快捷鍵速查表"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.35)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-sm p-5 border space-y-2 text-xs shadow-lg"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-lg)",
        }}
      >
        <div className="flex items-center justify-between pb-1">
          <h2 className="text-sm font-semibold">快捷鍵速查表</h2>
          <button
            type="button"
            aria-label="關閉快捷鍵速查表"
            onClick={onClose}
            className="px-2 py-0.5 border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            關閉
          </button>
        </div>
        <p>[ / ]：切換左側欄／右側欄</p>
        <p>↑ / ↓：上下捲動閱讀頁面</p>
        <p>Space / PageDown / PageUp：向下／向上翻屏捲動</p>
        <p>← / → 或 J / K：上一章／下一章</p>
        <p>F：切換極致專注模式</p>
        <p>S：PDF 區域截圖模式</p>
        <p>?：顯示／隱藏此速查表</p>
        <p>Esc：關閉彈窗或退出截圖模式</p>
      </div>
    </div>
  );
}
