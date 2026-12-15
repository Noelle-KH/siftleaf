import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TaxonomySettingsPanel } from "./TaxonomySettingsPanel";

describe("TaxonomySettingsPanel", () => {
  it("adds and removes preset Areas and preset Tags", () => {
    const onUpdate = vi.fn();

    render(
      <TaxonomySettingsPanel
        presetAreas={["Finance & Trading"]}
        presetTags={["quant"]}
        onUpdate={onUpdate}
      />,
    );

    expect(screen.getByText("Finance & Trading")).toBeInTheDocument();
    expect(screen.getByText("#quant")).toBeInTheDocument();

    // Add new Area
    fireEvent.change(screen.getByLabelText("新增領域 (Area)"), {
      target: { value: "Engineering" },
    });
    fireEvent.click(screen.getByRole("button", { name: "新增領域" }));
    expect(onUpdate).toHaveBeenCalledWith({
      presetAreas: ["Finance & Trading", "Engineering"],
    });

    // Remove existing Area
    fireEvent.click(screen.getByRole("button", { name: "移除領域 Finance & Trading" }));
    expect(onUpdate).toHaveBeenCalledWith({
      presetAreas: [],
    });

    // Add new Tag (strips leading #)
    fireEvent.change(screen.getByLabelText("新增標籤 (Tag)"), {
      target: { value: "#deep-work" },
    });
    fireEvent.click(screen.getByRole("button", { name: "新增標籤" }));
    expect(onUpdate).toHaveBeenCalledWith({
      presetTags: ["quant", "deep-work"],
    });

    // Remove existing Tag
    fireEvent.click(screen.getByRole("button", { name: "移除標籤 quant" }));
    expect(onUpdate).toHaveBeenCalledWith({
      presetTags: [],
    });
  });

  it("handles undefined presetAreas/presetTags gracefully when backend has not rolled out new fields", () => {
    const onUpdate = vi.fn();

    render(
      <TaxonomySettingsPanel
        presetAreas={undefined as unknown as string[]}
        presetTags={undefined as unknown as string[]}
        onUpdate={onUpdate}
      />,
    );

    expect(screen.getByText("尚未建立常用領域。")).toBeInTheDocument();
    expect(screen.getByText("尚未建立常用標籤。")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("新增領域 (Area)"), {
      target: { value: "Finance" },
    });
    fireEvent.click(screen.getByRole("button", { name: "新增領域" }));
    expect(onUpdate).toHaveBeenCalledWith({ presetAreas: ["Finance"] });
  });
});
