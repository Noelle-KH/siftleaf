import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_USER_PREFERENCES } from "@siftleaf/shared";
import { AppearanceProvider } from "../../design-system/theme";
import { PreferencesPanel } from "./PreferencesPanel";

describe("PreferencesPanel", () => {
  it("updates theme, accent, typography, and custom 5-color highlight palette", () => {
    const onUpdate = vi.fn();

    render(
      <AppearanceProvider>
        <PreferencesPanel preferences={DEFAULT_USER_PREFERENCES} onUpdate={onUpdate} />
      </AppearanceProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "sepia" }));
    expect(onUpdate).toHaveBeenCalledWith({ theme: "sepia" });
    expect(document.documentElement.getAttribute("data-theme")).toBe("sepia");

    fireEvent.click(screen.getByRole("button", { name: "sage" }));
    expect(onUpdate).toHaveBeenCalledWith({ accentColor: "sage" });
    expect(document.documentElement.getAttribute("data-accent")).toBe("sage");

    fireEvent.click(screen.getByRole("button", { name: "明體／襯線" }));
    expect(onUpdate).toHaveBeenCalledWith({ fontFamily: "serif" });
    expect(document.documentElement.getAttribute("data-font")).toBe("serif");

    // Edit semantic highlight label for yellow (核心觀點 -> 交易紀律)
    const yellowInput = screen.getByLabelText("螢光筆名稱 yellow");
    fireEvent.change(yellowInput, { target: { value: "交易紀律" } });
    fireEvent.blur(yellowInput);

    const lastCall = onUpdate.mock.calls.at(-1)?.[0];
    expect(lastCall?.highlightPalette).toHaveLength(5);
    expect(lastCall?.highlightPalette?.[0]?.label).toBe("交易紀律");

    // Reorder: move second item (blue) up to position 0
    const moveUpBtn = screen.getByRole("button", { name: "上移 blue" });
    fireEvent.click(moveUpBtn);

    const reorderCall = onUpdate.mock.calls.at(-1)?.[0];
    expect(reorderCall?.highlightPalette?.map((c: { key: string }) => c.key)).toEqual([
      "blue",
      "yellow",
      "green",
      "purple",
      "coral",
    ]);
    expect(reorderCall?.highlightPalette?.map((c: { order: number }) => c.order)).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });
});
