import { useCallback, useState } from "react";
import type { HighlightColorKey, Rect2D } from "@siftleaf/shared";
import { apiUrl } from "../../lib/api";
import type { NoteAnnotationItem } from "./NoteItemCard";

export function useAnnotations(onStatusMessage: (msg: string) => void) {
  const [annotations, setAnnotations] = useState<NoteAnnotationItem[]>([]);

  const loadAnnotations = useCallback(async (bookId: string) => {
    const res = await fetch(apiUrl(`/api/books/${bookId}/annotations`), { credentials: "include" });
    if (res.ok) {
      setAnnotations((await res.json()) as NoteAnnotationItem[]);
    }
  }, []);

  const createHighlight = useCallback(
    async (
      selectedBookId: string | null,
      payload: {
        colorKey: HighlightColorKey;
        textQuote: string;
        textPrefix?: string | null;
        textSuffix?: string | null;
        chapterTitle: string;
        location: string;
        noteMarkdown?: string | null;
      },
    ) => {
      if (!selectedBookId) return;

      const res = await fetch(apiUrl(`/api/books/${selectedBookId}/annotations`), {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          colorKey: payload.colorKey,
          chapterTitle: payload.chapterTitle,
          location: payload.location,
          textQuote: payload.textQuote,
          ...(payload.textPrefix ? { textPrefix: payload.textPrefix } : {}),
          ...(payload.textSuffix ? { textSuffix: payload.textSuffix } : {}),
          noteMarkdown: payload.noteMarkdown ?? null,
        }),
      });
      if (res.ok) {
        const created = (await res.json()) as NoteAnnotationItem;
        setAnnotations((prev) => [...prev, created]);
        if (payload.noteMarkdown) {
          onStatusMessage("已將 AI 回覆存入筆記");
        }
      }
    },
    [onStatusMessage],
  );

  const updateAnnotation = useCallback(
    async (
      annotationId: string,
      patch: { colorKey?: HighlightColorKey; noteMarkdown?: string | null },
    ) => {
      const res = await fetch(apiUrl(`/api/annotations/${annotationId}`), {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const updated = (await res.json()) as NoteAnnotationItem;
        setAnnotations((prev) => prev.map((a) => (a.id === annotationId ? updated : a)));
      }
    },
    [],
  );

  const deleteAnnotation = useCallback(
    async (annotationId: string) => {
      if (annotationId.startsWith("demo-")) {
        setAnnotations((prev) => prev.filter((a) => a.id !== annotationId));
        onStatusMessage("已刪除劃線筆記");
        return;
      }
      const res = await fetch(apiUrl(`/api/annotations/${annotationId}`), {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setAnnotations((prev) => prev.filter((a) => a.id !== annotationId));
        onStatusMessage("已刪除劃線筆記");
      }
    },
    [onStatusMessage],
  );

  const capturePdfCrop = useCallback(
    async (
      selectedBookId: string | null,
      payload: { page: number; blob: Blob; cropRect: Rect2D },
    ) => {
      if (!selectedBookId) return;
      const formData = new FormData();
      formData.append("file", payload.blob, `crop-p${payload.page}.png`);
      formData.append("page", String(payload.page));
      formData.append("colorKey", "blue");
      formData.append("chapterTitle", `Page ${payload.page}`);
      formData.append("cropRect", JSON.stringify(payload.cropRect));

      const res = await fetch(apiUrl(`/api/books/${selectedBookId}/annotations/crop`), {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (res.ok) {
        const created = (await res.json()) as NoteAnnotationItem;
        setAnnotations((prev) => [...prev, created]);
        onStatusMessage(`已擷取第 ${payload.page} 頁區域截圖`);
      }
    },
    [onStatusMessage],
  );

  return {
    annotations,
    setAnnotations,
    loadAnnotations,
    createHighlight,
    updateAnnotation,
    deleteAnnotation,
    capturePdfCrop,
  };
}
