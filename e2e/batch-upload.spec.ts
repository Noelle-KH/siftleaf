import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";

async function buildEpubBuffer(
  title: string,
  chapterBody: string,
  uniqueSeed: number,
): Promise<Buffer> {
  const pad = randomBytes(24 + uniqueSeed * 19).toString("hex");
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );
  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/" version="3.0">
  <metadata>
    <dc:title>${title}</dc:title>
    <dc:creator>E2E Batch Author</dc:creator>
  </metadata>
  <manifest>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>`,
  );
  zip.file(
    "OEBPS/ch1.xhtml",
    `<html><head><title>${title} Chapter 1</title></head><body><h1>${title}</h1><p>${chapterBody}</p><!-- ${pad} --></body></html>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

async function loginLocally(page: Page) {
  await page.goto("/");
  const loginLink = page.getByRole("link", { name: /使用 Google 帳號登入/i });
  await expect(loginLink).toBeVisible();
  await loginLink.click();
  await expect(page.getByRole("button", { name: /\+ 上傳 EPUB \/ PDF/i })).toBeVisible();
}

test.describe.serial("Batch EPUB/PDF Upload & Duplicate Blocking (FR-02)", () => {
  test("uploads 3 EPUBs in batch, keeps summary open, verifies all 3 readers have content, and blocks duplicate uploads", async ({
    page,
  }) => {
    const createdBookIds: string[] = [];
    page.on("response", async (res) => {
      if (res.url().endsWith("/api/books") && res.request().method() === "POST" && res.ok()) {
        try {
          const data = (await res.json()) as { id?: string };
          if (data.id) createdBookIds.push(data.id);
        } catch {
          // ignore
        }
      }
    });

    await loginLocally(page);

    try {
      const suffix = Date.now();
      const booksSpec = [
        {
          filename: `batch-alpha-${suffix}.epub`,
          title: `Batch Book Alpha ${suffix}`,
          body: `Unique Alpha Content Marker ${suffix}`,
        },
        {
          filename: `batch-beta-${suffix}.epub`,
          title: `Batch Book Beta ${suffix}`,
          body: `Unique Beta Content Marker ${suffix}`,
        },
        {
          filename: `batch-gamma-${suffix}.epub`,
          title: `Batch Book Gamma ${suffix}`,
          body: `Unique Gamma Content Marker ${suffix}`,
        },
      ];

      const buffers = await Promise.all(
        booksSpec.map((b, idx) => buildEpubBuffer(b.title, b.body, idx + 1)),
      );

      // 1. Open upload modal, verify full-viewport backdrop (no bottom gap), and test Drag & Drop + multi-select
      await page.getByRole("button", { name: /\+ 上傳 EPUB \/ PDF/i }).click();
      const dialog = page.getByRole("dialog", { name: "上傳書籍" });
      await expect(dialog).toBeVisible();

      const viewport = page.viewportSize()!;
      const dialogBox = await dialog.boundingBox();
      expect(dialogBox).not.toBeNull();
      expect(dialogBox!.y).toBe(0);
      expect(Math.abs(dialogBox!.height - viewport.height)).toBeLessThanOrEqual(1);

      // Drag & drop first 2 EPUBs directly onto the modal form (outside the dashed box)
      const dataTransfer = await page.evaluateHandle(
        (items) => {
          const dt = new DataTransfer();
          for (const item of items) {
            const bytes = new Uint8Array(item.bytes);
            dt.items.add(new File([bytes], item.name, { type: "application/epub+zip" }));
          }
          return dt;
        },
        booksSpec.slice(0, 2).map((b, idx) => ({
          name: b.filename,
          bytes: Array.from(buffers[idx]!),
        })),
      );
      const modalForm = dialog.locator("form");
      await modalForm.dispatchEvent("dragenter", { dataTransfer });
      await modalForm.dispatchEvent("dragover", { dataTransfer });
      await modalForm.dispatchEvent("drop", { dataTransfer });

      await expect(dialog.getByTestId("upload-queue-list")).toBeVisible();
      await expect(dialog.getByLabel(`書名：${booksSpec[0]!.filename}`)).toHaveValue(
        booksSpec[0]!.title,
      );
      await expect(dialog.getByLabel(`書名：${booksSpec[1]!.filename}`)).toHaveValue(
        booksSpec[1]!.title,
      );

      // Append the 3rd EPUB via file input
      await dialog.locator('input[type="file"]').setInputFiles([
        {
          name: booksSpec[2]!.filename,
          mimeType: "application/epub+zip",
          buffer: buffers[2]!,
        },
      ]);

      await expect(dialog.getByLabel(`書名：${booksSpec[2]!.filename}`)).toHaveValue(
        booksSpec[2]!.title,
      );

      // 2. Start batch upload and verify modal stays open with completion summary
      await dialog.getByRole("button", { name: /開始上傳 \(3\)/ }).click();

      await expect(dialog.getByTestId("batch-upload-summary")).toContainText(
        "批量上傳完成：成功 3 本，失敗 0 本",
      );
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("已完成")).toHaveCount(3);

      await dialog.getByRole("button", { name: "完成並關閉" }).click();
      await expect(dialog).not.toBeVisible();

      // 3. Verify all 3 books appear in Library and each renders its own real chapter content
      for (const spec of booksSpec) {
        const bookBtn = page.getByRole("button", { name: new RegExp(spec.title) }).first();
        await expect(bookBtn).toBeVisible();
        await bookBtn.click();
        await expect(page.getByText(spec.body)).toBeVisible();
        await page.getByRole("button", { name: "書庫", exact: true }).click();
        await expect(page.getByRole("button", { name: /\+ 上傳 EPUB \/ PDF/i })).toBeVisible();
      }

      // 4. Attempt to upload 2 already-existing books -> blocked
      await page.getByRole("button", { name: /\+ 上傳 EPUB \/ PDF/i }).click();
      await expect(dialog).toBeVisible();
      await dialog.locator('input[type="file"]').setInputFiles([
        {
          name: booksSpec[0]!.filename,
          mimeType: "application/epub+zip",
          buffer: buffers[0]!,
        },
        {
          name: booksSpec[1]!.filename,
          mimeType: "application/epub+zip",
          buffer: buffers[1]!,
        },
      ]);

      await expect(dialog.getByText("重複書籍・已阻擋")).toHaveCount(2);
      const blockedSubmit = dialog.getByRole("button", { name: "沒有可上傳的新書籍" });
      await expect(blockedSubmit).toBeDisabled();

      // 5. Add 1 brand-new 4th book alongside duplicates -> only the 1 new book uploads
      const deltaTitle = `Batch Book Delta ${suffix}`;
      const deltaBody = `Unique Delta Content Marker ${suffix}`;
      const deltaBuf = await buildEpubBuffer(deltaTitle, deltaBody, 9);
      await dialog.locator('input[type="file"]').setInputFiles([
        {
          name: `batch-delta-${suffix}.epub`,
          mimeType: "application/epub+zip",
          buffer: deltaBuf,
        },
      ]);

      await dialog.getByRole("button", { name: /開始上傳 \(1\)/ }).click();
      await expect(dialog.getByTestId("batch-upload-summary")).toContainText(
        "批量上傳完成：成功 1 本，失敗 0 本，已阻擋重複 2 本",
      );
      await dialog.getByRole("button", { name: "完成並關閉" }).click();
      await expect(
        page.getByRole("button", { name: new RegExp(deltaTitle) }).first(),
      ).toBeVisible();
    } finally {
      for (const id of createdBookIds) {
        await page.request.delete(`/api/books/${id}`).catch(() => undefined);
      }
    }
  });
});
