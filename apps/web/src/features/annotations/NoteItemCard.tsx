import { useState } from "react";
import type { HighlightColorDefinition, HighlightColorKey } from "@siftleaf/shared";
import { apiUrl } from "../../lib/api";

export interface NoteAnnotationItem {
  id: string;
  bookId: string;
  type: "highlight" | "pdf_crop";
  colorKey: HighlightColorKey;
  chapterTitle: string | null;
  location: string;
  textQuote: string | null;
  textPrefix?: string | null;
  textSuffix?: string | null;
  noteMarkdown: string | null;
  imageStorageKey: string | null;
}

export interface NoteItemCardProps {
  annotation: NoteAnnotationItem;
  palette: readonly HighlightColorDefinition[];
  onUpdate: (
    annotationId: string,
    patch: { colorKey: HighlightColorKey; noteMarkdown: string | null },
  ) => void;
  onDelete: (annotationId: string) => void;
  onJumpToLocation?: (location: string, annotationId?: string) => void;
  onOcrAnnotation?: (annotationId: string) => void;
}

export function NoteItemCard({
  annotation,
  palette,
  onUpdate,
  onDelete,
  onJumpToLocation,
  onOcrAnnotation,
}: NoteItemCardProps) {
  const [editing, setEditing] = useState(false);
  const [draftNote, setDraftNote] = useState(annotation.noteMarkdown ?? "");
  const [draftColor, setDraftColor] = useState<HighlightColorKey>(annotation.colorKey);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const orderedPalette = [...palette].sort((a, b) => a.order - b.order);

  const handleOpenEdit = () => {
    setDraftNote(annotation.noteMarkdown ?? "");
    setDraftColor(annotation.colorKey);
    setEditing(true);
  };

  const handleSave = () => {
    const trimmed = draftNote.trim();
    onUpdate(annotation.id, {
      colorKey: draftColor,
      noteMarkdown: trimmed ? trimmed : null,
    });
    setEditing(false);
  };

  return (
    <div
      data-testid={`note-card-${annotation.id}`}
      className="p-2.5 border text-xs space-y-2"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        borderLeftWidth: "3px",
        borderLeftColor: `var(--hl-${annotation.colorKey}-edge)`,
        borderRadius: "var(--radius-sm)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 space-y-1">
          {annotation.chapterTitle && (
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {annotation.chapterTitle}
            </div>
          )}
          <p>{annotation.textQuote ?? `[PDF 截圖 · ${annotation.location}]`}</p>
        </div>

        <div className="inline-flex items-center gap-1 shrink-0">
          {onJumpToLocation && (
            <button
              type="button"
              aria-label={`跳轉原文 ${annotation.id}`}
              title="跳轉至原文位置"
              onClick={() => onJumpToLocation(annotation.location, annotation.id)}
              className="px-1.5 py-0.5 text-xs border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent-primary)",
              }}
            >
              跳轉
            </button>
          )}
          {!editing && (
            <button
              type="button"
              aria-label={`編輯筆記 ${annotation.id}`}
              onClick={handleOpenEdit}
              className="px-1.5 py-0.5 text-xs border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              編輯
            </button>
          )}
          {confirmDelete ? (
            <>
              <button
                type="button"
                aria-label={`確認刪除筆記 ${annotation.id}`}
                onClick={() => {
                  setConfirmDelete(false);
                  onDelete(annotation.id);
                }}
                className="px-1.5 py-0.5 text-xs font-medium cursor-pointer"
                style={{
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--status-danger)",
                  color: "var(--accent-contrast)",
                }}
              >
                確認
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-1.5 py-0.5 text-xs border cursor-pointer"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                取消
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-label={`刪除筆記 ${annotation.id}`}
              onClick={() => setConfirmDelete(true)}
              className="px-1.5 py-0.5 text-xs border cursor-pointer"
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
      </div>

      {annotation.type === "pdf_crop" && annotation.imageStorageKey && (
        <div className="space-y-1.5">
          <img
            src={apiUrl(`/api/annotations/${annotation.id}/image`)}
            alt="PDF 區域截圖"
            className="max-w-full rounded border"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          {onOcrAnnotation && (
            <button
              type="button"
              onClick={() => onOcrAnnotation(annotation.id)}
              className="px-2 py-1 text-xs border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: "var(--accent-primary)",
                color: "var(--accent-primary)",
                backgroundColor: "var(--accent-subtle)",
              }}
            >
              辨識圖片文字 (OCR)
            </button>
          )}
        </div>
      )}

      {editing ? (
        <div className="space-y-2 pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-1.5">
            {orderedPalette.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-label={`選擇顏色 ${item.label}`}
                title={item.label}
                onClick={() => setDraftColor(item.key)}
                className="w-4 h-4 rounded-full border cursor-pointer"
                style={{
                  backgroundColor: `var(--hl-${item.key}-edge)`,
                  borderColor:
                    draftColor === item.key ? "var(--text-primary)" : "var(--border-subtle)",
                  borderWidth: draftColor === item.key ? "2px" : "1px",
                }}
              />
            ))}
          </div>
          <textarea
            aria-label="編輯筆記心得"
            rows={3}
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            placeholder="寫下你的個人心得或反思..."
            className="w-full px-2 py-1.5 text-xs border"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
              borderRadius: "var(--radius-sm)",
            }}
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-2 py-1 text-xs border cursor-pointer"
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
              onClick={handleSave}
              className="px-2.5 py-1 text-xs font-medium cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-contrast)",
              }}
            >
              儲存筆記
            </button>
          </div>
        </div>
      ) : (
        annotation.noteMarkdown && (
          <p className="whitespace-pre-wrap" style={{ color: "var(--text-secondary)" }}>
            {annotation.noteMarkdown}
          </p>
        )
      )}
    </div>
  );
}
