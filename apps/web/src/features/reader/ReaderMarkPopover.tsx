import type { RefObject } from "react";
import type { HighlightColorDefinition, HighlightColorKey } from "@siftleaf/shared";

export interface ReaderHighlightMarkRef {
  id: string;
  colorKey: HighlightColorKey;
  noteMarkdown?: string | null;
}

export interface ActiveMarkPopoverState {
  mark: ReaderHighlightMarkRef;
  noteDraft: string;
  top: number;
  left: number;
}

export interface ReaderMarkPopoverProps {
  popover: ActiveMarkPopoverState;
  popoverRef: RefObject<HTMLDivElement | null>;
  palette: readonly HighlightColorDefinition[];
  onChangeColor: (id: string, colorKey: HighlightColorKey) => void;
  onChangeDraft: (noteDraft: string) => void;
  onSaveNote: (id: string, noteMarkdown: string | null) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
  canUpdate: boolean;
}

/** Quick-edit popover rendered when clicking an existing highlight <mark>. */
export function ReaderMarkPopover({
  popover,
  popoverRef,
  palette,
  onChangeColor,
  onChangeDraft,
  onSaveNote,
  onDelete,
  onClose,
  canUpdate,
}: ReaderMarkPopoverProps) {
  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="快速編輯劃線"
      data-testid="mark-quick-popover"
      className="fixed z-40 w-72 p-3 border shadow-lg space-y-2.5 text-xs"
      style={{
        top: `${popover.top}px`,
        left: `${popover.left}px`,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        borderRadius: "var(--radius-md)",
        color: "var(--text-primary)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {[...palette]
            .sort((a, b) => a.order - b.order)
            .map((item) => {
              const selected = popover.mark.colorKey === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  title={item.label}
                  aria-label={`改色為 ${item.label}`}
                  onClick={() => onChangeColor(popover.mark.id, item.key)}
                  className="w-5 h-5 rounded-full cursor-pointer"
                  style={{
                    backgroundColor: `var(--hl-${item.key}-edge)`,
                    outline: selected ? "2px solid var(--accent-primary)" : "none",
                    outlineOffset: "2px",
                  }}
                />
              );
            })}
        </div>
        {onDelete && (
          <button
            type="button"
            onClick={() => {
              onDelete(popover.mark.id);
              onClose();
            }}
            className="px-2 py-0.5 border cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              borderColor: "var(--border-subtle)",
              color: "var(--status-danger)",
            }}
          >
            刪除劃線
          </button>
        )}
      </div>

      {canUpdate && (
        <div className="space-y-1.5">
          <textarea
            aria-label="快速編輯心得"
            rows={2}
            value={popover.noteDraft}
            onChange={(e) => onChangeDraft(e.target.value)}
            placeholder="輸入個人心得..."
            className="w-full px-2 py-1 text-xs border"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="px-2 py-1 border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveNote(popover.mark.id, popover.noteDraft.trim() || null);
                onClose();
              }}
              className="px-2.5 py-1 font-medium cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-contrast)",
              }}
            >
              儲存心得
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
