import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

const TEST_USER = {
  id: "u1",
  email: "dev@siftleaf.local",
  name: "Local Reader",
  avatarUrl: null,
  planTier: "free" as const,
};

describe("App workbench", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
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

    // Switch to Reader (Focus Mode by default)
    fireEvent.click(screen.getByRole("button", { name: "閱讀器" }));
    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-focus-mode", "true");

    // Switch to Stats
    fireEvent.click(screen.getByRole("button", { name: "閱讀統計" }));
    expect(screen.getByText("今日閱讀")).toBeInTheDocument();

    vi.unstubAllGlobals();
  });

  it("synthesizes real AI atomic cards and passes them to ObsidianExportModal instead of hardcoded mock data", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).includes("/api/ai/synthesize")) {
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
                source: "Siftleaf Demo Book",
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App initialUser={TEST_USER} skipInitialFetch />);
    fireEvent.click(screen.getByRole("button", { name: "閱讀器" }));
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
});
