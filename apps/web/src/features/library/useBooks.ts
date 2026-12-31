import { useCallback, useState } from "react";
import type { Book, BookStatus } from "@siftleaf/shared";
import { apiUrl } from "../../lib/api";

const STATUS_DISPLAY: Record<BookStatus, string> = {
  inbox: "Inbox",
  later: "Later",
  archive: "Archive",
};

export interface UploadBookPayload {
  file: File;
  title: string;
  author: string;
  area?: string;
  tags?: string[];
  cover?: Blob;
  totalPages?: number;
  onProgress?: (percent: number) => void;
}

export type UploadBookResult = { ok: true; book: Book } | { ok: false; error: string };

function buildUploadFormData(payload: UploadBookPayload): FormData {
  const formData = new FormData();
  formData.append("file", payload.file);
  formData.append("title", payload.title);
  if (payload.author) formData.append("author", payload.author);
  if (payload.area) formData.append("area", payload.area);
  if (payload.tags && payload.tags.length > 0) {
    formData.append("tags", JSON.stringify(payload.tags));
  }
  if (payload.cover) {
    formData.append("cover", payload.cover, "cover.png");
  }
  if (typeof payload.totalPages === "number" && payload.totalPages > 0) {
    formData.append("totalPages", String(payload.totalPages));
  }
  return formData;
}

function uploadViaXhr(
  formData: FormData,
  onProgress: (percent: number) => void,
): Promise<{ status: number; bodyText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", apiUrl("/api/books"));
    xhr.withCredentials = true;

    xhr.upload?.addEventListener("progress", (e) => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    });

    xhr.addEventListener("load", () => {
      resolve({ status: xhr.status, bodyText: xhr.responseText ?? "" });
    });

    xhr.addEventListener("error", () => {
      reject(new Error("網路連線異常，請重試"));
    });

    xhr.addEventListener("abort", () => {
      reject(new Error("上傳已取消"));
    });

    xhr.send(formData);
  });
}

export function useBooks(onStatusMessage: (msg: string) => void) {
  const [books, setBooks] = useState<Book[]>([]);

  const uploadBook = useCallback(
    async (payload: UploadBookPayload): Promise<UploadBookResult> => {
      const formData = buildUploadFormData(payload);

      if (payload.onProgress && typeof XMLHttpRequest !== "undefined") {
        try {
          const { status, bodyText } = await uploadViaXhr(formData, payload.onProgress);
          if (status >= 200 && status < 300) {
            payload.onProgress(100);
            const created = JSON.parse(bodyText) as Book;
            setBooks((prev) => [created, ...prev]);
            onStatusMessage(`已上傳：${created.title}`);
            return { ok: true, book: created };
          }
          let errMsg = `HTTP ${status}`;
          try {
            const parsed = JSON.parse(bodyText) as { error?: string };
            if (parsed.error) errMsg = parsed.error;
          } catch {
            // Keep HTTP status fallback
          }
          onStatusMessage(`上傳失敗：${errMsg}`);
          return { ok: false, error: errMsg };
        } catch (err) {
          const message = err instanceof Error ? err.message : "網路連線異常，請重試";
          onStatusMessage(`上傳失敗：${message}`);
          return { ok: false, error: message };
        }
      }

      try {
        const res = await fetch(apiUrl("/api/books"), {
          method: "POST",
          credentials: "include",
          body: formData,
        });
        if (res.ok) {
          const created = (await res.json()) as Book;
          setBooks((prev) => [created, ...prev]);
          onStatusMessage(`已上傳：${created.title}`);
          return { ok: true, book: created };
        }
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        const message = err.error ?? `HTTP ${res.status}`;
        onStatusMessage(`上傳失敗：${message}`);
        return { ok: false, error: message };
      } catch (err) {
        const message = err instanceof Error ? err.message : "網路連線異常，請重試";
        onStatusMessage(`上傳失敗：${message}`);
        return { ok: false, error: message };
      }
    },
    [onStatusMessage],
  );

  const changeBookStatus = useCallback(
    async (bookId: string, status: BookStatus) => {
      const target = books.find((b) => b.id === bookId);
      const res = await fetch(apiUrl(`/api/books/${bookId}`), {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        const updated = (await res.json()) as Book;
        setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
        onStatusMessage(`已將「${target?.title ?? "書籍"}」移至 ${STATUS_DISPLAY[status]}`);
      } else {
        onStatusMessage(`狀態更新失敗 (${res.status})`);
      }
    },
    [books, onStatusMessage],
  );

  const deleteBook = useCallback(
    async (bookId: string): Promise<boolean> => {
      const res = await fetch(apiUrl(`/api/books/${bookId}`), {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setBooks((prev) => prev.filter((b) => b.id !== bookId));
        onStatusMessage("已刪除書籍");
        return true;
      }
      return false;
    },
    [onStatusMessage],
  );

  const updateProgress = useCallback(
    async (bookId: string, progressPercent: number, lastLocation: string) => {
      const res = await fetch(apiUrl(`/api/books/${bookId}/progress`), {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ progressPercent, lastLocation }),
      });
      if (res.ok) {
        const updated = (await res.json()) as Book;
        setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      }
    },
    [],
  );

  const saveSummary = useCallback(
    async (bookId: string, payload: { area: string; summaryMarkdown: string }) => {
      const res = await fetch(apiUrl(`/api/books/${bookId}`), {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const updated = (await res.json()) as Book;
        setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        onStatusMessage("已儲存整書總結");
      }
    },
    [onStatusMessage],
  );

  const updateBook = useCallback(
    async (
      bookId: string,
      patch: { title?: string; author?: string; area?: string; tags?: string[] },
    ) => {
      const res = await fetch(apiUrl(`/api/books/${bookId}`), {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const updated = (await res.json()) as Book;
        setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        onStatusMessage(`已更新「${updated.title}」的資訊`);
      } else {
        onStatusMessage(`更新書籍資訊失敗 (${res.status})`);
      }
    },
    [onStatusMessage],
  );

  const toggleStarBook = useCallback(
    async (bookId: string, isStarred: boolean) => {
      const res = await fetch(apiUrl(`/api/books/${bookId}`), {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isStarred }),
      });
      if (res.ok) {
        const updated = (await res.json()) as Book;
        setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      } else {
        onStatusMessage(`更新星號標記失敗 (${res.status})`);
      }
    },
    [onStatusMessage],
  );

  return {
    books,
    setBooks,
    uploadBook,
    changeBookStatus,
    updateBook,
    toggleStarBook,
    deleteBook,
    updateProgress,
    saveSummary,
  };
}
