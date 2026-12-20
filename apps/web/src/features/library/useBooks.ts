import { useCallback, useState } from "react";
import type { Book, BookStatus } from "@siftleaf/shared";
import { apiUrl } from "../../lib/api";

const STATUS_DISPLAY: Record<BookStatus, string> = {
  inbox: "Inbox",
  later: "Later",
  archive: "Archive",
};

export function useBooks(onStatusMessage: (msg: string) => void) {
  const [books, setBooks] = useState<Book[]>([]);

  const uploadBook = useCallback(
    async (payload: {
      file: File;
      title: string;
      author: string;
      area?: string;
      tags?: string[];
      cover?: Blob;
      totalPages?: number;
    }): Promise<string | void> => {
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

      const res = await fetch(apiUrl("/api/books"), {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (res.ok) {
        const created = (await res.json()) as Book;
        setBooks((prev) => [created, ...prev]);
        onStatusMessage(`已上傳：${created.title}`);
        return created.id;
      }
      const err = (await res.json()) as { error?: string };
      onStatusMessage(`上傳失敗：${err.error ?? res.status}`);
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

  return {
    books,
    setBooks,
    uploadBook,
    changeBookStatus,
    updateBook,
    deleteBook,
    updateProgress,
    saveSummary,
  };
}
