import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_HIGHLIGHT_PALETTE } from "@siftleaf/shared";
import { NoteItemCard } from "./NoteItemCard";

describe("NoteItemCard", () => {
  it("supports inline note editing, color change, jump-to-source, and two-step delete", () => {
    const onUpdate = vi.fn();
    const onDelete = vi.fn();
    const onJump = vi.fn();

    render(
      <NoteItemCard
        annotation={{
          id: "ann-1",
          bookId: "b1",
          type: "highlight",
          colorKey: "yellow",
          chapterTitle: "Chapter 2",
          location: "chapter:ch2",
          textQuote: "Systems beat willpower.",
          noteMarkdown: "Initial reflection",
          imageStorageKey: null,
        }}
        palette={DEFAULT_HIGHLIGHT_PALETTE}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onJumpToLocation={onJump}
      />,
    );

    // Clicking jump button navigates to real annotation location + id
    fireEvent.click(screen.getByRole("button", { name: /跳轉原文/ }));
    expect(onJump).toHaveBeenCalledWith("chapter:ch2", "ann-1");

    // Inline edit note text and switch color to green
    fireEvent.click(screen.getByRole("button", { name: "編輯筆記 ann-1" }));
    const textarea = screen.getByLabelText("編輯筆記心得");
    fireEvent.change(textarea, { target: { value: "Updated insight for Obsidian" } });
    fireEvent.click(screen.getByRole("button", { name: "選擇顏色 金句／案例" }));
    fireEvent.click(screen.getByRole("button", { name: "儲存筆記" }));

    expect(onUpdate).toHaveBeenCalledWith("ann-1", {
      colorKey: "green",
      noteMarkdown: "Updated insight for Obsidian",
    });

    // Two-step delete
    fireEvent.click(screen.getByRole("button", { name: "刪除筆記 ann-1" }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "確認刪除筆記 ann-1" }));
    expect(onDelete).toHaveBeenCalledWith("ann-1");
  });
});
