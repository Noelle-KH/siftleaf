import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import JSZip from "jszip";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { bookCache } from "./lib/bookCache";

const TEST_USER = {
  id: "u1",
  email: "dev@siftleaf.local",
  name: "Local Reader",
  avatarUrl: null,
  planTier: "free" as const,
};

describe("App workbench", () => {
  beforeEach(async () => {
    window.history.replaceState(null, "", "/");
    await bookCache.clear();
  });
  it("renders LoginView when unauthenticated", () => {
    render(<App initialUser={null} skipInitialFetch />);
    expect(screen.getByRole("link", { name: /使用 Google 帳號登入/i })).toBeInTheDocument();
  });

  it("navigates across Library, Reader, Stats, and Settings and toggles themes", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      }),
    );

    render(<App initialUser={TEST_USER} skipInitialFetch />);
    expect(screen.getByRole("heading", { name: "Siftleaf" })).toBeInTheDocument();

    // Switch to Settings and toggle theme/accent
    fireEvent.click(screen.getByRole("button", { name: "設定" }));
    fireEvent.click(screen.getByRole("button", { name: /暖紙/ }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("sepia");

    fireEvent.click(screen.getByRole("button", { name: /暖琥珀/ }));
    expect(document.documentElement.getAttribute("data-accent")).toBe("amber");

    // Switch to Reader when no books are present -> shows empty-state guide (no demo book)
    fireEvent.click(screen.getByRole("button", { name: "閱讀器" }));
    expect(screen.getByTestId("reader-empty-state")).toBeInTheDocument();
    expect(screen.queryByText("Chapter 1: Focus First")).not.toBeInTheDocument();

    // Switch to Stats
    fireEvent.click(screen.getByRole("button", { name: "閱讀統計" }));
    expect(screen.getByText("今日閱讀")).toBeInTheDocument();

    vi.unstubAllGlobals();
  });

  it("synthesizes real AI atomic cards and passes them to ObsidianExportModal instead of hardcoded mock data", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.endsWith("/api/auth/me")) {
        return { ok: true, status: 200, json: async () => ({ user: TEST_USER }) };
      }
      if (target.endsWith("/api/books")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              id: "b1",
              title: "Deep Work",
              author: "Cal Newport",
              format: "epub",
              status: "inbox",
              area: "Productivity",
              tags: [],
              fileSizeBytes: 100,
              totalPages: null,
              hasCover: false,
              isStarred: true,
              progressPercent: 20,
              lastLocation: null,
              summaryMarkdown: null,
              lastReadAt: "2026-12-30T00:00:00.000Z",
              createdAt: "2026-12-30T00:00:00.000Z",
            },
          ],
        };
      }
      if (target.endsWith("/api/preferences")) {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      if (target.endsWith("/api/ai/config")) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      if (target.endsWith("/api/export-templates")) {
        return { ok: true, status: 200, json: async () => [] };
      }
      if (target.includes("/api/books/b1/annotations")) {
        return { ok: true, status: 200, json: async () => [] };
      }
      if (target.includes("/api/ai/synthesize")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            cards: [
              {
                title: "Compounding Focus",
                tags: ["deep-work"],
                coreInsight: "Uninterrupted blocks compound learning speed.",
                relatedLinks: ["[[Productivity]]"],
                source: "Deep Work",
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    const bookBtn = await screen.findByRole("button", { name: /^Deep Work/i });
    fireEvent.click(bookBtn);
    fireEvent.click(screen.getByRole("button", { name: "筆記" }));

    fireEvent.click(screen.getByRole("button", { name: "AI 拆解原子卡片" }));
    expect(await screen.findByText(/已生成 1 張原子卡片/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "開啟 Obsidian 匯出預覽" }));
    fireEvent.click(screen.getByRole("tab", { name: /形態 B/ }));
    expect(screen.getByTestId("obsidian-live-preview").textContent).toContain(
      "# Compounding Focus",
    );
    expect(screen.getByTestId("obsidian-live-preview").textContent).not.toContain(
      "Focus First Reading",
    );

    vi.unstubAllGlobals();
  });

  it("syncs tab navigation to URL paths and displays Render cold-start notice after 2 seconds", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );

    const { unmount } = render(<App />);
    expect(screen.getByText("載入 Siftleaf 中...")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.getByText(/雲端伺服器喚醒中/)).toBeInTheDocument();

    unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();

    // Direct URL entry to /stats opens StatsDashboard immediately
    window.history.replaceState(null, "", "/stats");
    render(<App initialUser={TEST_USER} skipInitialFetch />);
    expect(screen.getByText("今日閱讀")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "設定" }));
    expect(window.location.pathname).toBe("/settings");
  });

  it("does not re-fetch EPUB file when reading progress updates", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package><manifest>
        <item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/>
        <item id="c2" href="c2.xhtml" media-type="application/xhtml+xml"/>
      </manifest><spine>
        <itemref idref="c1"/>
        <itemref idref="c2"/>
      </spine></package>`,
    );
    zip.file("OEBPS/c1.xhtml", `<html><body><h1>Ch 1</h1><p>First.</p></body></html>`);
    zip.file("OEBPS/c2.xhtml", `<html><body><h1>Ch 2</h1><p>Second.</p></body></html>`);
    const epubBuffer = await zip.generateAsync({ type: "arraybuffer" });

    const baseBook = {
      id: "b1",
      title: "Antifragile",
      author: "Taleb",
      format: "epub" as const,
      status: "inbox" as const,
      area: null,
      tags: [],
      fileSizeBytes: epubBuffer.byteLength,
      totalPages: null,
      progressPercent: 0,
      lastLocation: null,
      summaryMarkdown: null,
      lastReadAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    let fileFetchCount = 0;
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith("/api/auth/me")) {
        return { ok: true, status: 200, json: async () => ({ user: TEST_USER }) };
      }
      if (target.endsWith("/api/preferences")) {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      if (target.endsWith("/api/books")) {
        return { ok: true, status: 200, json: async () => [baseBook] };
      }
      if (target.endsWith("/api/books/b1/file")) {
        fileFetchCount += 1;
        return { ok: true, status: 200, arrayBuffer: async () => epubBuffer.slice(0) };
      }
      if (target.endsWith("/api/books/b1/progress") && init?.method === "PUT") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ...baseBook,
            progressPercent: 100,
            lastLocation: "chapter:epub-ch-2",
          }),
        };
      }
      if (target.includes("/annotations") || target.endsWith("/api/export-templates")) {
        return { ok: true, status: 200, json: async () => [] };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    const openBtn = await screen.findByRole("button", { name: /^Antifragile/i });
    fireEvent.click(openBtn);

    expect(await screen.findByTestId("active-chapter")).toHaveTextContent("Ch 1");
    expect(fileFetchCount).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /下一章/i }));
    await waitFor(() => {
      expect(screen.getByTestId("active-chapter")).toHaveTextContent("Ch 2");
    });

    await waitFor(() => {
      expect(screen.getByTestId("reader-progress-bar")).toHaveAttribute("aria-valuenow", "100");
    });

    expect(fileFetchCount).toBe(1);

    // Return to library and reopen the same book -> should hit local cache without re-fetching
    fireEvent.click(screen.getByRole("button", { name: "書庫" }));
    const reopenBtn = await screen.findByRole("button", { name: /^Antifragile/i });
    fireEvent.click(reopenBtn);
    await waitFor(() => {
      expect(screen.getByTestId("active-chapter")).toHaveTextContent("Ch 2");
    });
    expect(fileFetchCount).toBe(1);

    vi.unstubAllGlobals();
  });
});
