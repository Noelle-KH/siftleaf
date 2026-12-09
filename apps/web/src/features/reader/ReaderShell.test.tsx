import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReaderShell } from "./ReaderShell";

const SAMPLE_CHAPTERS = [
  { id: "ch1", title: "Chapter 1: Focus", text: "Deep work requires uninterrupted focus blocks." },
  { id: "ch2", title: "Chapter 2: Systems", text: "Systems beat willpower in daily reading." },
];

describe("ReaderShell (Focus Mode, Shortcuts & Search)", () => {
  it("opens in Focus Mode with both sidebars collapsed by default", () => {
    render(<ReaderShell title="Deep Work" format="epub" chapters={SAMPLE_CHAPTERS} />);

    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-focus-mode", "true");
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("right-sidebar")).not.toBeInTheDocument();
  });

  it("handles [, ], F, S, ? shortcuts and disables them when focus is inside an input or textarea", () => {
    render(<ReaderShell title="Charts" format="pdf" chapters={SAMPLE_CHAPTERS} />);

    // '[' toggles left sidebar
    fireEvent.keyDown(window, { key: "[" });
    expect(screen.getByTestId("left-sidebar")).toBeInTheDocument();

    // ']' toggles right sidebar
    fireEvent.keyDown(window, { key: "]" });
    expect(screen.getByTestId("right-sidebar")).toBeInTheDocument();

    // 'S' toggles PDF crop mode
    fireEvent.keyDown(window, { key: "s" });
    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-crop-mode", "true");

    // '?' toggles shortcut cheatsheet
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: /快捷鍵速查表/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: /快捷鍵速查表/i })).not.toBeInTheDocument();

    // Focus inside search <input> -> single-key shortcuts MUST be ignored
    const searchInput = screen.getByLabelText("書內全文搜尋");
    searchInput.focus();
    fireEvent.keyDown(searchInput, { key: "[" });
    expect(screen.getByTestId("left-sidebar")).toBeInTheDocument(); // still open!
    fireEvent.keyDown(searchInput, { key: "f" });
    expect(screen.getByTestId("left-sidebar")).toBeInTheDocument();

    // 'F' outside input re-enters Focus Mode and collapses both sidebars
    searchInput.blur();
    fireEvent.keyDown(window, { key: "f" });
    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-focus-mode", "true");
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("right-sidebar")).not.toBeInTheDocument();
  });

  it("supports EPUB paginated/scrolled mode switch while preserving current chapter and in-book search", () => {
    render(<ReaderShell title="Deep Work" format="epub" chapters={SAMPLE_CHAPTERS} />);

    // Open left sidebar and search for "willpower"
    fireEvent.keyDown(window, { key: "[" });
    const searchInput = screen.getByLabelText("書內全文搜尋");
    fireEvent.change(searchInput, { target: { value: "willpower" } });

    const hitButton = screen.getByRole("button", { name: /Chapter 2: Systems/i });
    fireEvent.click(hitButton);
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2: Systems");

    // Toggle scrolled mode -> chapter preserved
    fireEvent.click(screen.getByRole("button", { name: /連續捲動/i }));
    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-reading-mode", "scrolled");
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2: Systems");
  });
});
