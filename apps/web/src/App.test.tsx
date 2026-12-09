import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "./App";

const TEST_USER = {
  id: "u1",
  email: "dev@siftleaf.local",
  name: "Local Reader",
  avatarUrl: null,
  planTier: "free" as const,
};

describe("App workbench", () => {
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
    fireEvent.click(screen.getByRole("button", { name: "sepia" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("sepia");

    fireEvent.click(screen.getByRole("button", { name: "amber" }));
    expect(document.documentElement.getAttribute("data-accent")).toBe("amber");

    // Switch to Reader (Focus Mode by default)
    fireEvent.click(screen.getByRole("button", { name: "閱讀器" }));
    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-focus-mode", "true");

    // Switch to Stats
    fireEvent.click(screen.getByRole("button", { name: "閱讀統計" }));
    expect(screen.getByText("今日閱讀")).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
