import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ExportTemplatesPanel, type ExportTemplateItem } from "./ExportTemplatesPanel";

const SAMPLE_TEMPLATES: ExportTemplateItem[] = [
  {
    id: "tpl-1",
    name: "Zettelkasten 讀書筆記",
    mode: "book_note",
    templateBody: "# {{title}}\n\n{{annotations}}",
    groupBy: "color",
    imagePathPrefix: "assets/{{book_slug}}/",
    isDefault: true,
  },
];

describe("ExportTemplatesPanel", () => {
  it("lists templates, creates a new template, edits/updates, and deletes with two-step confirmation", () => {
    const onCreate = vi.fn();
    const onUpdate = vi.fn();
    const onDelete = vi.fn();

    render(
      <ExportTemplatesPanel
        templates={SAMPLE_TEMPLATES}
        onCreate={onCreate}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />,
    );

    // Existing template is rendered with default badge
    expect(screen.getByText("Zettelkasten 讀書筆記")).toBeInTheDocument();
    expect(screen.getByText("預設")).toBeInTheDocument();

    // Create a new template
    fireEvent.change(screen.getByLabelText("範本名稱"), {
      target: { value: "精簡書摘範本" },
    });
    fireEvent.change(screen.getByLabelText("預設分組"), {
      target: { value: "color" },
    });
    fireEvent.change(screen.getByLabelText("圖片路徑前綴"), {
      target: { value: "attachments/{{book_slug}}/" },
    });
    fireEvent.change(screen.getByLabelText("範本內容"), {
      target: { value: "# {{title}}\n\n## 摘要\n{{summary}}\n\n{{annotations}}" },
    });
    fireEvent.click(screen.getByRole("button", { name: "新增範本" }));

    expect(onCreate).toHaveBeenCalledWith({
      name: "精簡書摘範本",
      mode: "book_note",
      groupBy: "color",
      imagePathPrefix: "attachments/{{book_slug}}/",
      templateBody: "# {{title}}\n\n## 摘要\n{{summary}}\n\n{{annotations}}",
      isDefault: false,
    });

    // Edit existing template
    fireEvent.click(screen.getByRole("button", { name: "編輯" }));
    fireEvent.change(screen.getByLabelText("範本名稱"), {
      target: { value: "Zettelkasten v2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存變更" }));
    expect(onUpdate).toHaveBeenCalledWith("tpl-1", {
      name: "Zettelkasten v2",
      groupBy: "color",
      imagePathPrefix: "assets/{{book_slug}}/",
      templateBody: "# {{title}}\n\n{{annotations}}",
      isDefault: true,
    });

    // Two-step delete
    fireEvent.click(screen.getByRole("button", { name: "刪除" }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "確認刪除" }));
    expect(onDelete).toHaveBeenCalledWith("tpl-1");
  });
});
