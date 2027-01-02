import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NoteAnnotationItem } from "./NoteItemCard";
import { useAnnotations } from "./useAnnotations";

const SAMPLE_NOTE: NoteAnnotationItem = {
  id: "a1",
  bookId: "b1",
  type: "highlight",
  colorKey: "yellow",
  chapterTitle: "Ch 1",
  location: "chapter:ch1",
  textQuote: "Compounding",
  textPrefix: null,
  textSuffix: null,
  imageStorageKey: null,
  noteMarkdown: null,
};

describe("useAnnotations", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads annotations, creates highlights with optional note toast, updates, and deletes", async () => {
    const fetchMock = vi
      .fn()
      // loadAnnotations
      .mockResolvedValueOnce(new Response(JSON.stringify([SAMPLE_NOTE]), { status: 200 }))
      // createHighlight with noteMarkdown
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...SAMPLE_NOTE, id: "a2", noteMarkdown: "AI reply" }), {
          status: 201,
        }),
      )
      // updateAnnotation
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...SAMPLE_NOTE, colorKey: "green", noteMarkdown: "Updated" }),
          { status: 200 },
        ),
      )
      // deleteAnnotation
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    vi.stubGlobal("fetch", fetchMock);

    const onStatus = vi.fn();
    const { result } = renderHook(() => useAnnotations(onStatus));

    await act(async () => {
      await result.current.loadAnnotations("b1");
    });
    expect(result.current.annotations).toHaveLength(1);

    // Null bookId guard does not call fetch
    await act(async () => {
      await result.current.createHighlight(null, {
        colorKey: "yellow",
        textQuote: "Ignored",
        chapterTitle: "Ch 1",
        location: "chapter:ch1",
      });
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.createHighlight("b1", {
        colorKey: "blue",
        textQuote: "Insight",
        textPrefix: "before ",
        textSuffix: " after",
        chapterTitle: "Ch 1",
        location: "chapter:ch1",
        noteMarkdown: "AI reply",
      });
    });
    expect(result.current.annotations).toHaveLength(2);
    expect(onStatus).toHaveBeenCalledWith("已將 AI 回覆存入筆記");

    await act(async () => {
      await result.current.updateAnnotation("a1", {
        colorKey: "green",
        noteMarkdown: "Updated",
      });
    });
    expect(result.current.annotations[0]?.colorKey).toBe("green");

    // Local demo- prefix deletes without fetch
    act(() => {
      result.current.setAnnotations((prev) => [...prev, { ...SAMPLE_NOTE, id: "demo-1" }]);
    });
    await act(async () => {
      await result.current.deleteAnnotation("demo-1");
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    await act(async () => {
      await result.current.deleteAnnotation("a1");
    });
    expect(result.current.annotations.map((a) => a.id)).toEqual(["a2"]);
    expect(onStatus).toHaveBeenCalledWith("已刪除劃線筆記");
  });

  it("captures PDF crop FormData when bookId is present and ignores null bookId", async () => {
    const cropNote: NoteAnnotationItem = {
      ...SAMPLE_NOTE,
      id: "c1",
      type: "pdf_crop",
      colorKey: "blue",
      chapterTitle: "Page 3",
      location: "page:3",
      textQuote: null,
      imageStorageKey: "users/u1/crops/c1.png",
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(cropNote), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const onStatus = vi.fn();
    const { result } = renderHook(() => useAnnotations(onStatus));
    const blob = new Blob(["png"], { type: "image/png" });

    await act(async () => {
      await result.current.capturePdfCrop(null, {
        page: 3,
        blob,
        cropRect: { x: 0.1, y: 0.1, width: 0.4, height: 0.4 },
      });
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.capturePdfCrop("b1", {
        page: 3,
        blob,
        cropRect: { x: 0.1, y: 0.1, width: 0.4, height: 0.4 },
      });
    });
    expect(result.current.annotations).toHaveLength(1);
    expect(onStatus).toHaveBeenCalledWith("已擷取第 3 頁區域截圖");
  });
});
