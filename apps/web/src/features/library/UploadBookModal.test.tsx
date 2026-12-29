import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import JSZip from "jszip";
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
    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledWith(
        expect.objectContaining({
          file,
          title: "Quantitative-Trading",
          author: "",
          onProgress: expect.any(Function),
        }),
      );
    });
  });

  it("supports drag-and-drop file selection and closes on Escape or backdrop click", () => {
    const onClose = vi.fn();
    const onUpload = vi.fn().mockResolvedValue(undefined);

    render(<UploadBookModal isOpen onClose={onClose} onUpload={onUpload} />);

    const dropzone = screen.getByTestId("upload-dropzone");
    const droppedFile = new File(["PK\x03\x04test"], "Deep-Work.epub", {
      type: "application/epub+zip",
    });

    fireEvent.dragOver(dropzone, { dataTransfer: { files: [droppedFile] } });
    fireEvent.drop(dropzone, { dataTransfer: { files: [droppedFile] } });

    expect(screen.getByLabelText("書名")).toHaveValue("Deep-Work");
    expect(screen.getByText(/已選擇：Deep-Work\.epub/)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    const dialogBackdrop = screen.getByRole("dialog", { name: "上傳書籍" });
    fireEvent.click(dialogBackdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("supports quick-picking preset Areas and Tags when uploading a book", async () => {
    const onClose = vi.fn();
    const onUpload = vi.fn().mockResolvedValue(undefined);

    render(
      <UploadBookModal
        isOpen
        onClose={onClose}
        onUpload={onUpload}
        presetAreas={["Finance & Trading", "Engineering"]}
        presetTags={["quant", "deep-work"]}
      />,
    );

    const file = new File(["%PDF-1.7\ntest"], "Momentum.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("選擇 EPUB 或 PDF 檔案"), {
      target: { files: [file] },
    });

    // Click preset Area chip & preset Tag chips
    fireEvent.click(screen.getByRole("button", { name: "Finance & Trading" }));
    fireEvent.click(screen.getByRole("button", { name: "+ #quant" }));
    fireEvent.click(screen.getByRole("button", { name: "+ #deep-work" }));

    fireEvent.click(screen.getByRole("button", { name: "確認上傳" }));
    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledWith(
        expect.objectContaining({
          file,
          title: "Momentum",
          author: "",
          area: "Finance & Trading",
          tags: ["quant", "deep-work"],
          onProgress: expect.any(Function),
        }),
      );
    });
  });

  it("auto-fills title, author, and cover Blob when selecting a valid EPUB", async () => {
    const zip = new JSZip();
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package xmlns:dc="http://purl.org/dc/elements/1.1/">
        <metadata><dc:title>Antifragile</dc:title><dc:creator>Nassim Taleb</dc:creator></metadata>
        <manifest><item id="cov" href="cover.png" media-type="image/png" properties="cover-image"/></manifest>
        <spine/>
      </package>`,
    );
    zip.file("OEBPS/cover.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const epubBuf = await zip.generateAsync({ type: "arraybuffer" });

    const onUpload = vi.fn().mockResolvedValue(undefined);
    render(<UploadBookModal isOpen onClose={vi.fn()} onUpload={onUpload} />);

    const epubFile = new File([epubBuf], "raw-filename.epub", { type: "application/epub+zip" });
    if (typeof epubFile.arrayBuffer !== "function") {
      Object.defineProperty(epubFile, "arrayBuffer", { value: async () => epubBuf });
    }

    fireEvent.change(screen.getByLabelText("選擇 EPUB 或 PDF 檔案"), {
      target: { files: [epubFile] },
    });

    await waitFor(() => {
      expect(screen.getByLabelText("書名")).toHaveValue("Antifragile");
      expect(screen.getByLabelText("作者")).toHaveValue("Nassim Taleb");
    });

    fireEvent.click(screen.getByRole("button", { name: "確認上傳" }));
    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledWith(
        expect.objectContaining({
          file: epubFile,
          title: "Antifragile",
          author: "Nassim Taleb",
          cover: expect.any(Blob),
          onProgress: expect.any(Function),
        }),
      );
    });
  });

  it("switches to batch queue mode for multiple files, supports title edits, shared taxonomy, and removing items", async () => {
    const onClose = vi.fn();
    const onUpload = vi.fn().mockResolvedValue({ ok: true });

    render(
      <UploadBookModal
        isOpen
        onClose={onClose}
        onUpload={onUpload}
        onOpenBook={vi.fn()}
        presetAreas={["Finance & Trading"]}
        presetTags={["quant"]}
      />,
    );

    const file1 = new File(["%PDF-1.7"], "Book-One.pdf", { type: "application/pdf" });
    const file2 = new File(["PK\x03\x04"], "Book-Two.epub", { type: "application/epub+zip" });
    const input = screen.getByLabelText("選擇 EPUB 或 PDF 檔案") as HTMLInputElement;
    expect(input.multiple).toBe(true);

    fireEvent.change(input, { target: { files: [file1, file2] } });

    // Batch mode hides "open immediately" and renders queue list
    expect(screen.queryByText("上傳完成後立即開啟閱讀")).not.toBeInTheDocument();
    expect(screen.getByTestId("upload-queue-list")).toBeInTheDocument();

    // Edit title for Book-One.pdf
    fireEvent.change(screen.getByLabelText("書名：Book-One.pdf"), {
      target: { value: "Book One Revised" },
    });

    // Append a 3rd file via drop, then remove it
    const file3 = new File(["%PDF-1.7"], "Book-Three.pdf", { type: "application/pdf" });
    fireEvent.drop(screen.getByTestId("upload-dropzone"), {
      dataTransfer: { files: [file3] },
    });
    expect(screen.getByLabelText("書名：Book-Three.pdf")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "移除 Book-Three.pdf" }));
    expect(screen.queryByLabelText("書名：Book-Three.pdf")).not.toBeInTheDocument();

    // Apply shared Area and Tag
    fireEvent.click(screen.getByRole("button", { name: "Finance & Trading" }));
    fireEvent.click(screen.getByRole("button", { name: "+ #quant" }));

    fireEvent.click(screen.getByRole("button", { name: /開始上傳 \(2\)/ }));

    // Batch mode keeps modal open with completion summary until user clicks 完成並關閉
    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("batch-upload-summary")).toHaveTextContent(
        "批量上傳完成：成功 2 本，失敗 0 本",
      );
    });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "完成並關閉" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    expect(onUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        file: file1,
        title: "Book One Revised",
        area: "Finance & Trading",
        tags: ["quant"],
      }),
    );
    expect(onUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        file: file2,
        title: "Book-Two",
        area: "Finance & Trading",
        tags: ["quant"],
      }),
    );
  });

  it("pre-validates unsupported files, oversized files, and blocks existing-library duplicates", async () => {
    const onUpload = vi.fn().mockResolvedValue({ ok: true });
    const existingBooks = [
      { id: "b1", title: "Deep Work", format: "epub" as const, fileSizeBytes: 1234 },
    ];

    render(
      <UploadBookModal
        isOpen
        onClose={vi.fn()}
        onUpload={onUpload}
        existingBooks={existingBooks}
      />,
    );

    const dupBook = new File(["%PDF-1.7"], "deep work.pdf", { type: "application/pdf" });
    const newBook = new File(["%PDF-1.7"], "Brand-New.pdf", { type: "application/pdf" });
    const badExt = new File(["hello"], "notes.txt", { type: "text/plain" });
    const oversized = new File(["%PDF-1.7"], "Huge.pdf", { type: "application/pdf" });
    Object.defineProperty(oversized, "size", { value: 101 * 1024 * 1024 });

    fireEvent.change(screen.getByLabelText("選擇 EPUB 或 PDF 檔案"), {
      target: { files: [dupBook, newBook, badExt, oversized] },
    });

    expect(screen.getByText(/重複書籍・已阻擋/)).toBeInTheDocument();
    expect(screen.getByText(/不支援的格式/)).toBeInTheDocument();
    expect(screen.getByText(/100MB/)).toBeInTheDocument();

    // Only the 1 non-duplicate valid file is eligible for upload
    fireEvent.click(screen.getByRole("button", { name: /開始上傳 \(1\)/ }));
    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(1);
    });
    expect(onUpload).toHaveBeenCalledWith(expect.objectContaining({ file: newBook }));
    expect(screen.getByTestId("batch-upload-summary")).toHaveTextContent("已阻擋重複 1 本");
  });

  it("blocks upload in single-file mode when book already exists in library", () => {
    const onUpload = vi.fn();
    render(
      <UploadBookModal
        isOpen
        onClose={vi.fn()}
        onUpload={onUpload}
        existingBooks={[{ id: "b1", title: "Deep Work", format: "epub", fileSizeBytes: 5000 }]}
      />,
    );

    const dupFile = new File(["%PDF-1.7"], "deep work.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("選擇 EPUB 或 PDF 檔案"), {
      target: { files: [dupFile] },
    });

    expect(screen.getByText(/重複書籍・已阻擋/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "確認上傳" })).toBeDisabled();
    expect(onUpload).not.toHaveBeenCalled();

    // User can remove the selected single file without cancelling the modal
    fireEvent.click(screen.getByRole("button", { name: "移除 deep work.pdf" }));
    expect(screen.queryByText(/重複書籍・已阻擋/)).not.toBeInTheDocument();
    expect(screen.queryByText(/已選擇：deep work\.pdf/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "確認上傳" })).toBeEnabled();
  });

  it("shows real-time progress bar, enforces concurrency <= 2, and supports retrying failed items", async () => {
    let activeUploads = 0;
    let maxActiveUploads = 0;
    let shouldFailSecond = true;

    const onClose = vi.fn();
    const onUpload = vi
      .fn()
      .mockImplementation(async (payload: { file: File; onProgress?: (pct: number) => void }) => {
        activeUploads += 1;
        maxActiveUploads = Math.max(maxActiveUploads, activeUploads);
        payload.onProgress?.(45);
        await new Promise((r) => setTimeout(r, 20));
        activeUploads -= 1;

        if (payload.file.name === "B.pdf" && shouldFailSecond) {
          return { ok: false, error: "SERVER_ERROR" };
        }
        payload.onProgress?.(100);
        return {
          ok: true,
          book: { id: payload.file.name },
        };
      });

    render(<UploadBookModal isOpen onClose={onClose} onUpload={onUpload} />);

    const files = ["A.pdf", "B.pdf", "C.pdf", "D.pdf"].map(
      (name) => new File(["%PDF-1.7"], name, { type: "application/pdf" }),
    );
    fireEvent.change(screen.getByLabelText("選擇 EPUB 或 PDF 檔案"), {
      target: { files },
    });

    fireEvent.click(screen.getByRole("button", { name: /開始上傳 \(4\)/ }));

    // While uploading, Escape should not close the modal and progressbar should be rendered
    await waitFor(() => {
      expect(screen.getAllByRole("progressbar").length).toBeGreaterThan(0);
    });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();

    // After partial failure, modal stays open and offers retry button
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /重試失敗項目 \(1\)/ })).toBeInTheDocument();
    });
    expect(maxActiveUploads).toBeLessThanOrEqual(2);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText(/SERVER_ERROR/)).toBeInTheDocument();

    // Retry succeeds -> shows completion summary -> user clicks 完成並關閉
    shouldFailSecond = false;
    fireEvent.click(screen.getByRole("button", { name: /重試失敗項目 \(1\)/ }));
    await waitFor(() => {
      expect(screen.getByTestId("batch-upload-summary")).toHaveTextContent(
        "批量上傳完成：成功 4 本，失敗 0 本",
      );
    });
    expect(onUpload).toHaveBeenCalledTimes(5);
    fireEvent.click(screen.getByRole("button", { name: "完成並關閉" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("pre-populates queue from initialFiles and calls onConsumeInitialFiles", () => {
    const onConsumeInitialFiles = vi.fn();
    const initialFiles = [
      new File(["%PDF-1.7"], "Dropped-1.pdf", { type: "application/pdf" }),
      new File(["%PDF-1.7"], "Dropped-2.pdf", { type: "application/pdf" }),
    ];

    render(
      <UploadBookModal
        isOpen
        onClose={vi.fn()}
        onUpload={vi.fn().mockResolvedValue({ ok: true })}
        initialFiles={initialFiles}
        onConsumeInitialFiles={onConsumeInitialFiles}
      />,
    );

    expect(onConsumeInitialFiles).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("書名：Dropped-1.pdf")).toBeInTheDocument();
    expect(screen.getByLabelText("書名：Dropped-2.pdf")).toBeInTheDocument();
  });

  it("accepts files dropped anywhere on the modal form even outside the dropzone box", () => {
    render(<UploadBookModal isOpen onClose={vi.fn()} onUpload={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "上傳書籍" });
    const form = dialog.querySelector("form")!;
    const file1 = new File(["%PDF-1.7"], "FormDrop-1.pdf", { type: "application/pdf" });
    const file2 = new File(["%PDF-1.7"], "FormDrop-2.pdf", { type: "application/pdf" });

    fireEvent.dragEnter(form, { dataTransfer: { files: [file1, file2] } });
    fireEvent.dragOver(form, { dataTransfer: { files: [file1, file2] } });
    fireEvent.drop(form, { dataTransfer: { files: [file1, file2] } });

    expect(screen.getByTestId("upload-queue-list")).toBeInTheDocument();
    expect(screen.getByLabelText("書名：FormDrop-1.pdf")).toBeInTheDocument();
    expect(screen.getByLabelText("書名：FormDrop-2.pdf")).toBeInTheDocument();
  });
});
