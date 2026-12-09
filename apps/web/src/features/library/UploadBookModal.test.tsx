import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UploadBookModal } from "./UploadBookModal";

describe("UploadBookModal", () => {
  it("opens modal, validates empty submission, auto-fills title from file, and uploads", async () => {
    const onClose = vi.fn();
    const onUpload = vi.fn().mockResolvedValue(undefined);

    render(<UploadBookModal isOpen onClose={onClose} onUpload={onUpload} />);

    expect(screen.getByRole("dialog", { name: "上傳書籍" })).toBeInTheDocument();

    // Submitting without file shows error
    fireEvent.click(screen.getByRole("button", { name: "確認上傳" }));
    expect(screen.getByText(/請先選擇一個/i)).toBeInTheDocument();

    // Select a PDF file
    const file = new File(["%PDF-1.7\ntest"], "Quantitative-Trading.pdf", {
      type: "application/pdf",
    });
    const input = screen.getByLabelText("選擇 EPUB 或 PDF 檔案");
    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getByLabelText("書名")).toHaveValue("Quantitative-Trading");

    fireEvent.click(screen.getByRole("button", { name: "確認上傳" }));
    expect(onUpload).toHaveBeenCalledWith({
      file,
      title: "Quantitative-Trading",
      author: "",
    });
  });
});
