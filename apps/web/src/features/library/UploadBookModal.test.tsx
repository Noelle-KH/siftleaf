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
    expect(onUpload).toHaveBeenCalledWith({
      file,
      title: "Quantitative-Trading",
      author: "",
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

  it("supports quick-picking preset Areas and Tags when uploading a book", () => {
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
    expect(onUpload).toHaveBeenCalledWith({
      file,
      title: "Momentum",
      author: "",
      area: "Finance & Trading",
      tags: ["quant", "deep-work"],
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
        }),
      );
    });
  });
});
