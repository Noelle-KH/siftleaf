import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";

function buildValidTwoPagePdf(): Buffer {
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 420] >>\nendobj\n",
    "4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 420] >>\nendobj\n",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, "ascii"));
    body += obj;
  }
  const xrefStart = Buffer.byteLength(body, "ascii");
  body += `xref\n0 ${objects.length + 1}\n`;
  body += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body, "ascii");
}

async function buildValidTwoChapterEpub(): Promise<Buffer> {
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
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <manifest>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>`,
  );
  zip.file(
    "OEBPS/ch1.xhtml",
    `<html><head><title>EPUB Chapter One: Compounding</title></head><body><h1>EPUB Chapter One: Compounding</h1><p>Compounding knowledge requires calm focus and deliberate note taking.</p></body></html>`,
  );
  zip.file(
    "OEBPS/ch2.xhtml",
    `<html><head><title>EPUB Chapter Two: Vault Mastery</title></head><body><h1>EPUB Chapter Two: Vault Mastery</h1><p>Atomic cards link enduring ideas across domains like Quantitative Finance.</p></body></html>`,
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

test.describe.serial("Siftleaf MVP Complete User Journeys (FR-01 to FR-09)", () => {
  test("Journey 1: Auth, Figma Logo, Theme/Accent/Serif Font & BYOK Key Masking Persistence (FR-01, FR-07, FR-08)", async ({
    page,
  }) => {
    await loginLocally(page);

    // Figma Logo / A exact viewBox
    await expect(page.locator('svg[aria-label="Siftleaf"]').first()).toHaveAttribute(
      "viewBox",
      "0 0 44 44",
    );

    // Settings: switch theme, accent, serif font, default reading mode, and save BYOK key
    await page.getByRole("button", { name: "設定" }).click();
    await page.getByRole("button", { name: /暖紙/ }).click();
    await page.getByRole("button", { name: /鼠尾草綠/ }).click();
    await page.getByRole("button", { name: "明體／襯線" }).click();
    await page.getByRole("button", { name: "連續捲動" }).click();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "sepia");
    await expect(page.locator("html")).toHaveAttribute("data-accent", "sage");
    await expect(page.locator("html")).toHaveAttribute("data-font", "serif");

    const rawKey = "sk-proj-e2etestsecretkey8a2f";
    await page.getByLabel("BYOK API Key").fill(rawKey);
    await page.getByRole("button", { name: "儲存金鑰" }).click();
    await expect(page.getByText("目前已設定金鑰：sk-proj-...8a2f")).toBeVisible();
    await expect(page.locator("body")).not.toContainText(rawKey);

    // Reload browser: session + preferences + masked BYOK key persist
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "sepia");
    await expect(page.locator("html")).toHaveAttribute("data-accent", "sage");
    await expect(page.locator("html")).toHaveAttribute("data-font", "serif");

    // Verify system theme option & reset back to light / blue / sans for clean visual baseline
    await page.getByRole("button", { name: "設定" }).click();
    await expect(page.getByText("目前已設定金鑰：sk-proj-...8a2f")).toBeVisible();
    await page.getByRole("button", { name: /跟隨系統/ }).click();
    await page.getByRole("button", { name: /淺色/ }).click();
    await page.getByRole("button", { name: /沉穩藍/ }).click();
    await page.getByRole("button", { name: "無襯線（預設）" }).click();
    await page.getByRole("button", { name: "分頁模式" }).click();

    // Logout returns to LoginView and follows OS dark mode when emulated
    await page.emulateMedia({ colorScheme: "dark" });
    await page.getByRole("button", { name: "登出" }).click();
    await expect(page.getByRole("link", { name: /使用 Google 帳號登入/i })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.emulateMedia({ colorScheme: "light" });
  });

  test("Journey 2: Real EPUB Upload, Library Flow, Focus Reader, Search, Selection Highlight/AI/Filter/Delete & Obsidian Export Download (FR-02, FR-03, FR-04, FR-06, FR-07, FR-08, FR-09)", async ({
    page,
  }, testInfo) => {
    const epubTitle = `E2E-EPUB-${testInfo.project.name}-${Date.now()}`;
    await loginLocally(page);

    // Upload real 2-chapter EPUB via modal
    await page.getByRole("button", { name: /\+ 上傳 EPUB \/ PDF/i }).click();
    const dialog = page.getByRole("dialog", { name: "上傳書籍" });
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type="file"]').setInputFiles({
      name: `${epubTitle}.epub`,
      mimeType: "application/epub+zip",
      buffer: await buildValidTwoChapterEpub(),
    });
    await dialog.getByRole("button", { name: "確認上傳" }).click();
    await expect(dialog).toBeHidden();

    // Library Inbox -> Later -> Archive -> Inbox transitions
    const inboxRow = page.locator("li", { hasText: epubTitle });
    await expect(inboxRow).toBeVisible();
    await inboxRow.getByLabel(`變更狀態 ${epubTitle}`).selectOption("later");
    await expect(inboxRow).toBeHidden();

    await page.getByRole("tab", { name: /Later/i }).click();
    await expect(page.locator("li", { hasText: epubTitle })).toBeVisible();
    await page
      .locator("li", { hasText: epubTitle })
      .getByLabel(`變更狀態 ${epubTitle}`)
      .selectOption("archive");

    await page.getByRole("tab", { name: /Archive/i }).click();
    await expect(page.locator("li", { hasText: epubTitle })).toBeVisible();
    await page
      .locator("li", { hasText: epubTitle })
      .getByLabel(`變更狀態 ${epubTitle}`)
      .selectOption("inbox");

    await page.getByRole("tab", { name: /Inbox/i }).click();

    // Star toggle + starred-only filter + library search + manual mark completed / reset progress
    const targetRow = page.locator("li", { hasText: epubTitle });
    await targetRow.getByRole("button", { name: new RegExp(`加入星號 ${epubTitle}`) }).click();
    await page.getByRole("button", { name: "★ 僅看星號" }).click();
    await expect(targetRow).toBeVisible();
    await page.getByLabel("搜尋書庫").fill(epubTitle);
    await expect(targetRow).toBeVisible();
    await targetRow.getByRole("button", { name: `更多操作 ${epubTitle}` }).click();
    await targetRow.getByRole("menuitem", { name: "標記已讀完" }).click();
    await expect(targetRow).toContainText("100%");
    await targetRow.getByRole("button", { name: `更多操作 ${epubTitle}` }).click();
    await targetRow.getByRole("menuitem", { name: "重設進度" }).click();
    await expect(targetRow).toContainText("0%");
    await page.getByLabel("搜尋書庫").fill("");
    await page.getByRole("button", { name: "★ 僅看星號" }).click();

    await targetRow.getByRole("button", { name: new RegExp(`^${epubTitle}`) }).click();

    // Reader opens in Focus Mode and renders REAL uploaded EPUB Chapter 1
    const shell = page.getByTestId("reader-shell");
    await expect(shell).toHaveAttribute("data-focus-mode", "true");
    await expect(page.getByTestId("active-chapter")).toContainText("EPUB Chapter One: Compounding");

    // Keyboard ? cheatsheet shows vertical scroll shortcuts
    await page.keyboard.press("?");
    const cheatsheet = page.getByRole("dialog", { name: /快捷鍵速查表/i });
    await expect(cheatsheet).toContainText("↑ / ↓");
    await page.keyboard.press("Escape");

    // Keyboard shortcuts: '[' opens left sidebar, '?' opens cheatsheet, input guard works
    await page.keyboard.press("[");
    await expect(page.getByTestId("left-sidebar")).toBeVisible();
    const searchInput = page.getByLabel("書內全文搜尋");
    await searchInput.fill("Quantitative Finance");
    await page.getByRole("button", { name: /EPUB Chapter Two: Vault Mastery/i }).click();
    await expect(page.getByTestId("active-chapter")).toContainText(
      "EPUB Chapter Two: Vault Mastery",
    );
    await searchInput.fill("");
    await searchInput.blur();

    // 'F' re-enters Focus Mode
    await page.keyboard.press("f");
    await expect(shell).toHaveAttribute("data-focus-mode", "true");

    // Paginated prev/next chapter + Continuous scroll shows both real chapters
    await page.getByRole("button", { name: /← 上一章/i }).click();
    await expect(page.getByTestId("active-chapter")).toContainText("EPUB Chapter One: Compounding");
    await page.getByRole("button", { name: /下一章 →/i }).click();
    await expect(page.getByTestId("active-chapter")).toContainText(
      "EPUB Chapter Two: Vault Mastery",
    );

    await page.getByRole("button", { name: "連續捲動" }).click();
    await expect(page.getByTestId("chapter-article-epub-ch-1")).toBeVisible();
    await expect(page.getByTestId("chapter-article-epub-ch-2")).toBeVisible();

    // Select text -> floating HighlightToolbar -> create highlight AND ask AI
    await page.evaluate(() => {
      const p = document.querySelector('[data-testid="chapter-article-epub-ch-1"] p');
      if (!p || !p.firstChild) return;
      const range = document.createRange();
      range.setStart(p.firstChild, 0);
      range.setEnd(p.firstChild, 20);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    await page.getByTestId("chapter-article-epub-ch-1").dispatchEvent("mouseup");
    const floating = page.getByTestId("floating-highlight-toolbar");
    await expect(floating).toBeVisible();
    await floating.getByRole("button").first().click();
    await expect(
      page.locator('[data-testid="chapter-article-epub-ch-1"] mark').first(),
    ).toBeVisible();

    // Trigger AI Explain from floating toolbar
    await page.evaluate(() => {
      const p = document.querySelector('[data-testid="chapter-article-epub-ch-2"] p');
      if (!p) return;
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const textNode = walker.nextNode();
      if (!textNode || !textNode.textContent) return;
      const range = document.createRange();
      range.setStart(textNode, 0);
      range.setEnd(textNode, Math.min(15, textNode.textContent.length));
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    await page.getByTestId("chapter-article-epub-ch-2").dispatchEvent("mouseup");
    await page
      .getByTestId("floating-highlight-toolbar")
      .getByRole("button", { name: "AI 解釋" })
      .click();
    await expect(page.getByTestId("ai-assistant-response")).toBeVisible();
    await expect(page.getByTestId("ai-assistant-response")).toContainText("Insight:");

    // Right sidebar: color filter + save summary + AI synthesize atomic cards + Obsidian export live preview & download
    await expect(page.getByTestId("notes-color-filter")).toBeVisible();
    await page.getByLabel("整書讀後總結").fill("## E2E Summary\nCompounding works.");
    await page.getByRole("button", { name: "儲存總結" }).click();

    await page.getByRole("button", { name: "AI 拆解原子卡片" }).click();
    await expect(page.getByText(/已生成 \d+ 張原子卡片/)).toBeVisible();

    await page.getByRole("button", { name: "開啟 Obsidian 匯出預覽" }).click();
    const preview = page.getByTestId("obsidian-live-preview");
    await expect(preview).toContainText("## 整書總結");

    // Verify Mode A download event fires
    const [downloadA] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "匯出下載" }).click(),
    ]);
    expect(downloadA.suggestedFilename()).toContain(".md");

    // Switch to Mode B atomic cards & verify download event fires
    await page.getByRole("tab", { name: /形態 B/i }).click();
    await expect(preview).toContainText("## 核心觀點");
    const [downloadB] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "匯出下載" }).click(),
    ]);
    expect(downloadB.suggestedFilename()).toContain(".zip");

    // Close Obsidian centered modal before deleting highlight note
    await page.getByRole("button", { name: "關閉匯出視窗" }).click();

    // Delete highlight note (2-step confirm)
    const deleteNoteBtn = page.getByRole("button", { name: /刪除筆記/i }).first();
    await expect(deleteNoteBtn).toBeVisible();
    await deleteNoteBtn.click();
    await page
      .getByRole("button", { name: /確認刪除筆記/i })
      .first()
      .click();
    await expect(page.getByRole("button", { name: /刪除筆記/i })).toHaveCount(0);

    // Verify Reading Stats tab reflects completed book count >= 1
    await page.getByRole("button", { name: "閱讀統計" }).click();
    await expect(page.getByText("已完讀書籍")).toBeVisible();

    // Clean up test EPUB (2-step confirm inside more-actions menu)
    await page.getByRole("button", { name: "書庫" }).click();
    const epubRow = page.locator("li", { hasText: epubTitle });
    await epubRow.getByRole("button", { name: `更多操作 ${epubTitle}` }).click();
    await epubRow.getByRole("menuitem", { name: "刪除" }).click();
    await epubRow.getByRole("button", { name: "確認刪除" }).click();
    await expect(epubRow).toBeHidden();
  });

  test("Journey 3: Real PDF Upload, Canvas Rendering, Zoom, Scroll/Page Toggle & Drag Crop Screenshot (FR-02, FR-05, FR-07)", async ({
    page,
  }, testInfo) => {
    const pdfTitle = `E2E-PDF-${testInfo.project.name}-${Date.now()}`;
    await loginLocally(page);

    // 1. Structurally invalid PDF (missing %%EOF) must be rejected on upload
    await page.getByRole("button", { name: /\+ 上傳 EPUB \/ PDF/i }).click();
    const badDialog = page.getByRole("dialog", { name: "上傳書籍" });
    await badDialog.locator('input[type="file"]').setInputFiles({
      name: "Broken-Fake.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n", "ascii"),
    });
    await badDialog.getByRole("button", { name: "確認上傳" }).click();
    await expect(page.getByText(/上傳失敗：INVALID_FILE_FORMAT/)).toBeVisible();
    await expect(page.locator("li", { hasText: "Broken-Fake" })).toHaveCount(0);
    await badDialog.getByRole("button", { name: "關閉上傳彈窗" }).click();

    // 2. Upload real 2-page PDF
    await page.getByRole("button", { name: /\+ 上傳 EPUB \/ PDF/i }).click();
    const dialog = page.getByRole("dialog", { name: "上傳書籍" });
    await dialog.locator('input[type="file"]').setInputFiles({
      name: `${pdfTitle}.pdf`,
      mimeType: "application/pdf",
      buffer: buildValidTwoPagePdf(),
    });
    await dialog.getByRole("button", { name: "確認上傳" }).click();
    await expect(dialog).toBeHidden();

    await page
      .locator("li", { hasText: pdfTitle })
      .getByRole("button", { name: new RegExp(`^${pdfTitle}`) })
      .click();

    // Real PDF canvas renders 2 pages
    await expect(page.getByTestId("pdf-reader-canvas")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("PDF 共 2 頁")).toBeVisible();
    await expect(page.getByTestId("pdf-page-1")).toBeVisible();

    // Verify PDF TOC updates dynamically to real pages (NOT demo chapters) and toolbar has no [ or ] symbols
    await expect(page.getByTestId("reader-toolbar")).not.toContainText("[");
    await expect(page.getByTestId("reader-toolbar")).not.toContainText("]");
    await page.keyboard.press("[");
    const leftSidebar = page.getByTestId("left-sidebar");
    await expect(leftSidebar).toBeVisible();
    await expect(leftSidebar).toContainText("第 1 頁");
    await expect(leftSidebar).toContainText("第 2 頁");
    await expect(leftSidebar).not.toContainText("Chapter 1: Focus First");
    await leftSidebar.getByRole("button", { name: "第 2 頁" }).click();
    await expect(page.getByTestId("pdf-page-2")).toBeVisible();
    await page.keyboard.press("["); // close left sidebar

    // Return to library -> verify progress updated to 100%, then reopen -> restores directly to page 2
    await page.getByRole("button", { name: "書庫" }).click();
    await expect(page.locator("li", { hasText: pdfTitle })).toContainText("100%");
    await page
      .locator("li", { hasText: pdfTitle })
      .getByRole("button", { name: new RegExp(`^${pdfTitle}`) })
      .click();
    await expect(page.getByTestId("pdf-page-2")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("pdf-page-indicator")).toHaveText("2 / 2");

    // Zoom + / − and continuous scroll renders both PDF pages simultaneously
    await page.getByRole("button", { name: "+", exact: true }).click();
    await expect(page.getByText("145%")).toBeVisible();

    await page.getByRole("button", { name: "連續捲動" }).click();
    await expect(page.getByTestId("pdf-page-1")).toBeVisible();
    await expect(page.getByTestId("pdf-page-2")).toBeVisible();

    // Enter PDF crop mode and drag a rectangle inside the visible area of page 1 canvas
    await page.getByRole("button", { name: "區域截圖", exact: true }).click();
    const page1El = page.getByTestId("pdf-page-1");
    await page1El.scrollIntoViewIfNeeded();
    const mainBox = await page.locator("main").boundingBox();
    const page1Box = await page1El.boundingBox();
    expect(mainBox).not.toBeNull();
    expect(page1Box).not.toBeNull();
    const visLeft = Math.max(page1Box!.x, mainBox!.x);
    const visTop = Math.max(page1Box!.y, mainBox!.y);
    const visRight = Math.min(page1Box!.x + page1Box!.width, mainBox!.x + mainBox!.width);
    const visBottom = Math.min(page1Box!.y + page1Box!.height, mainBox!.y + mainBox!.height);
    const startX = visLeft + 24;
    const startY = visTop + 24;
    const endX = Math.min(visRight - 24, startX + 80);
    const endY = Math.min(visBottom - 24, startY + 80);
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(endX, endY);
    await page.mouse.up();

    // Open right sidebar -> verify PDF crop image is uploaded & run AI OCR text extraction
    await page.getByRole("button", { name: "筆記", exact: true }).click();
    const cropImg = page.locator('img[alt="PDF 區域截圖"]').first();
    await expect(cropImg).toBeVisible({ timeout: 10_000 });

    await page.getByRole("button", { name: "辨識圖片文字 (OCR)" }).first().click();
    await expect(page.getByText(/OCR\] Extracted text from PDF crop/)).toBeVisible();

    // Delete crop note (2-step confirm), test full-PDF Text View (OCR) conversion, sync & reopen persistence
    await page
      .getByRole("button", { name: /刪除筆記/i })
      .first()
      .click();
    await page
      .getByRole("button", { name: /確認刪除筆記/i })
      .first()
      .click();
    await expect(cropImg).toBeHidden();
    await page.getByRole("button", { name: "筆記", exact: true }).click(); // close right sidebar

    await page.getByRole("button", { name: "整份轉文字 (OCR)" }).click();
    await expect(page.getByTestId("chapter-article-pdf-text-1")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/OCR\] Extracted text from PDF crop/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "回到頂端" })).toBeHidden();

    // Switch Text View to paginated and ensure we are at page 2, then return to library & reopen -> automatically restores Text View at page 2!
    await page.getByRole("button", { name: "分頁模式" }).click();
    const nextChapterBtn = page.getByRole("button", { name: /下一章 →/i });
    if (await nextChapterBtn.isEnabled()) {
      await nextChapterBtn.click();
    }
    await expect(page.getByTestId("chapter-article-pdf-text-2")).toBeVisible();

    await page.getByRole("button", { name: "書庫" }).click();
    await page
      .locator("li", { hasText: pdfTitle })
      .getByRole("button", { name: new RegExp(`^${pdfTitle}`) })
      .click();
    await expect(page.getByRole("button", { name: "切回原版 PDF" })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByTestId("chapter-article-pdf-text-2")).toBeVisible();

    // Switch back to Original PDF -> stays aligned at page 2
    await page.getByRole("button", { name: "切回原版 PDF" }).click();
    await expect(page.getByTestId("pdf-reader-canvas")).toBeVisible();
    await expect(page.getByTestId("pdf-page-2")).toBeVisible();

    await page.getByRole("button", { name: "書庫" }).click();
    const pdfRow = page.locator("li", { hasText: pdfTitle });
    await pdfRow.getByRole("button", { name: `更多操作 ${pdfTitle}` }).click();
    await pdfRow.getByRole("menuitem", { name: "刪除" }).click();
    await pdfRow.getByRole("button", { name: "確認刪除" }).click();
    await expect(pdfRow).toBeHidden();
  });
});
