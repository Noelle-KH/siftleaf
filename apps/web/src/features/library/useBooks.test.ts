import { act, renderHook } from "@testing-library/react";
import type { Book } from "@siftleaf/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBooks } from "./useBooks";

const SAMPLE_BOOK: Book = {
  id: "b-new",
  title: "Momentum",
  author: "Author",
  format: "pdf",
  status: "inbox",
  area: null,
  tags: [],
  fileSizeBytes: 2048,
  totalPages: null,
  hasCover: false,
  progressPercent: 0,
  lastLocation: null,
  summaryMarkdown: null,
  lastReadAt: null,
  createdAt: "2026-12-29T00:00:00.000Z",
};

describe("useBooks.uploadBook", () => {
  const originalXhr = globalThis.XMLHttpRequest;

  afterEach(() => {
    globalThis.XMLHttpRequest = originalXhr;
    vi.restoreAllMocks();
  });

  it("uploads via XMLHttpRequest when onProgress is provided, emits progress, and updates books", async () => {
    const progressEvents: number[] = [];
    let capturedMethod = "";
    let capturedUrl = "";
    let capturedWithCredentials = false;

    class FakeXhr {
      status = 201;
      responseText = JSON.stringify(SAMPLE_BOOK);
      withCredentials = false;
      private listeners = new Map<string, Array<(e?: unknown) => void>>();
      upload = {
        addEventListener: (event: string, cb: (e?: unknown) => void) => {
          const list = this.listeners.get(`upload:${event}`) ?? [];
          list.push(cb);
          this.listeners.set(`upload:${event}`, list);
        },
      };

      addEventListener(event: string, cb: (e?: unknown) => void) {
        const list = this.listeners.get(event) ?? [];
        list.push(cb);
        this.listeners.set(event, list);
      }

      open(method: string, url: string) {
        capturedMethod = method;
        capturedUrl = url;
      }

      send() {
        capturedWithCredentials = this.withCredentials;
        for (const cb of this.listeners.get("upload:progress") ?? []) {
          cb({ lengthComputable: true, loaded: 50, total: 100 });
        }
        for (const cb of this.listeners.get("load") ?? []) {
          cb();
        }
      }
    }

    globalThis.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;

    const onStatus = vi.fn();
    const { result } = renderHook(() => useBooks(onStatus));

    const file = new File(["%PDF-1.7"], "Momentum.pdf", { type: "application/pdf" });
    let outcome: Awaited<ReturnType<typeof result.current.uploadBook>> | undefined;

    await act(async () => {
      outcome = await result.current.uploadBook({
        file,
        title: "Momentum",
        author: "Author",
        onProgress: (pct) => progressEvents.push(pct),
      });
    });

    expect(capturedMethod).toBe("POST");
    expect(capturedUrl).toMatch(/\/api\/books$/);
    expect(capturedWithCredentials).toBe(true);
    expect(progressEvents).toEqual([50, 100]);
    expect(outcome).toEqual({ ok: true, book: SAMPLE_BOOK });
    expect(result.current.books).toHaveLength(1);
    expect(result.current.books[0]?.id).toBe("b-new");
  });

  it("returns structured failure when XMLHttpRequest returns 4xx/5xx or errors", async () => {
    class ErrorXhr {
      status = 413;
      responseText = JSON.stringify({ error: "FILE_TOO_LARGE" });
      withCredentials = false;
      private listeners = new Map<string, Array<(e?: unknown) => void>>();
      upload = {
        addEventListener: () => undefined,
      };

      addEventListener(event: string, cb: (e?: unknown) => void) {
        const list = this.listeners.get(event) ?? [];
        list.push(cb);
        this.listeners.set(event, list);
      }

      open() {}

      send() {
        for (const cb of this.listeners.get("load") ?? []) {
          cb();
        }
      }
    }

    globalThis.XMLHttpRequest = ErrorXhr as unknown as typeof XMLHttpRequest;

    const onStatus = vi.fn();
    const { result } = renderHook(() => useBooks(onStatus));

    const file = new File(["%PDF-1.7"], "Big.pdf", { type: "application/pdf" });
    let outcome: Awaited<ReturnType<typeof result.current.uploadBook>> | undefined;

    await act(async () => {
      outcome = await result.current.uploadBook({
        file,
        title: "Big",
        author: "",
        onProgress: vi.fn(),
      });
    });

    expect(outcome).toEqual({ ok: false, error: "FILE_TOO_LARGE" });
    expect(result.current.books).toHaveLength(0);
    expect(onStatus).toHaveBeenCalledWith(expect.stringContaining("FILE_TOO_LARGE"));
  });
});
