import type { RefObject } from "react";

export interface ActiveFootnoteState {
  text: string;
  targetChapterId?: string;
  top: number;
  left: number;
}

export interface ReaderFootnotePopoverProps {
  footnote: ActiveFootnoteState;
  popoverRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  onJumpToChapter: (chapterId: string) => void;
}

/** Floating footnote explanation card with optional cross-chapter jump link. */
export function ReaderFootnotePopover({
  footnote,
  popoverRef,
  onClose,
  onJumpToChapter,
}: ReaderFootnotePopoverProps) {
  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="註腳說明"
      data-testid="footnote-popover"
      className="fixed z-40 w-72 max-w-[85vw] p-3 border shadow-lg space-y-2 text-xs"
      style={{
        top: `${footnote.top}px`,
        left: `${footnote.left}px`,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        borderRadius: "var(--radius-md)",
        color: "var(--text-primary)",
      }}
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold" style={{ color: "var(--accent-primary)" }}>
          註腳
        </span>
        <button
          type="button"
          aria-label="關閉註腳"
          onClick={onClose}
          className="px-1.5 py-0.5 border cursor-pointer"
          style={{
            borderRadius: "var(--radius-sm)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          關閉
        </button>
      </div>
      <p className="leading-relaxed" style={{ color: "var(--text-secondary)" }}>
        {footnote.text}
      </p>
      {footnote.targetChapterId && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={() => {
              const targetId = footnote.targetChapterId!;
              onClose();
              onJumpToChapter(targetId);
            }}
            className="px-2 py-1 text-xs font-medium border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: "var(--accent-primary)",
              backgroundColor: "var(--accent-subtle)",
              color: "var(--accent-primary)",
            }}
          >
            前往注釋處 →
          </button>
        </div>
      )}
    </div>
  );
}
