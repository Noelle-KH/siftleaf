import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import JSZip from "jszip";
import {
  buildRelativeImagePath,
  renderAtomicCardMarkdown,
  renderBookNoteMarkdown,
  slugifyFilename,
  type AtomicCardDraft,
  type ExportAnnotationItem,
} from "@siftleaf/shared";
import type { AppDatabase } from "../db/client.js";
import { exportTemplates } from "../db/schema.js";
import { SystemClock, type ClockPort, type StoragePort } from "../domain/ports.js";
import type { AnnotationService } from "./annotation.service.js";
import type { BookService } from "./book.service.js";
import type { PreferencesService } from "./preferences.service.js";

export interface ExportTemplateRecord {
  id: string;
  name: string;
  mode: "book_note" | "atomic_card";
  templateBody: string;
  groupBy: "chapter" | "color";
  imagePathPrefix: string;
  isDefault: boolean;
  createdAt: string;
}

export interface ExportResult {
  contentType: "text/markdown; charset=utf-8" | "application/zip";
  filename: string;
  body: Buffer | string;
}

export class ExportService {
  constructor(
    private readonly db: AppDatabase,
    private readonly bookService: BookService,
    private readonly annotationService: AnnotationService,
    private readonly preferencesService: PreferencesService,
    private readonly storage: StoragePort,
    private readonly clock: ClockPort = SystemClock,
  ) {}

  private toTemplateDto(row: typeof exportTemplates.$inferSelect): ExportTemplateRecord {
    return {
      id: row.id,
      name: row.name,
      mode: row.mode,
      templateBody: row.templateBody,
      groupBy: row.groupBy,
      imagePathPrefix: row.imagePathPrefix,
      isDefault: row.isDefault,
      createdAt: row.createdAt,
    };
  }

  async listTemplates(userId: string): Promise<ExportTemplateRecord[]> {
    const rows = await this.db
      .select()
      .from(exportTemplates)
      .where(eq(exportTemplates.userId, userId))
      .orderBy(asc(exportTemplates.createdAt));
    return rows.map((r) => this.toTemplateDto(r));
  }

  async createTemplate(
    userId: string,
    input: {
      name: string;
      mode: "book_note" | "atomic_card";
      templateBody: string;
      groupBy?: "chapter" | "color";
      imagePathPrefix?: string;
      isDefault?: boolean;
    },
  ): Promise<ExportTemplateRecord> {
    const id = randomUUID();
    const nowIso = new Date(this.clock.now()).toISOString();
    await this.db.insert(exportTemplates).values({
      id,
      userId,
      name: input.name,
      mode: input.mode,
      templateBody: input.templateBody,
      groupBy: input.groupBy ?? "chapter",
      imagePathPrefix: input.imagePathPrefix ?? "assets/{{book_slug}}/",
      isDefault: input.isDefault ?? false,
      createdAt: nowIso,
    });

    const rows = await this.db
      .select()
      .from(exportTemplates)
      .where(and(eq(exportTemplates.userId, userId), eq(exportTemplates.id, id)))
      .limit(1);
    return this.toTemplateDto(rows[0]!);
  }

  async updateTemplate(
    userId: string,
    templateId: string,
    patch: Partial<{
      name: string;
      templateBody: string;
      groupBy: "chapter" | "color";
      imagePathPrefix: string;
      isDefault: boolean;
    }>,
  ): Promise<ExportTemplateRecord | null> {
    const existing = await this.db
      .select({ id: exportTemplates.id })
      .from(exportTemplates)
      .where(and(eq(exportTemplates.userId, userId), eq(exportTemplates.id, templateId)))
      .limit(1);
    if (!existing[0]) return null;

    await this.db
      .update(exportTemplates)
      .set(patch)
      .where(and(eq(exportTemplates.userId, userId), eq(exportTemplates.id, templateId)));

    const rows = await this.db
      .select()
      .from(exportTemplates)
      .where(and(eq(exportTemplates.userId, userId), eq(exportTemplates.id, templateId)))
      .limit(1);
    return this.toTemplateDto(rows[0]!);
  }

  async deleteTemplate(userId: string, templateId: string): Promise<boolean> {
    const existing = await this.db
      .select({ id: exportTemplates.id })
      .from(exportTemplates)
      .where(and(eq(exportTemplates.userId, userId), eq(exportTemplates.id, templateId)))
      .limit(1);
    if (!existing[0]) return false;

    await this.db
      .delete(exportTemplates)
      .where(and(eq(exportTemplates.userId, userId), eq(exportTemplates.id, templateId)));
    return true;
  }

  async exportBook(
    userId: string,
    bookId: string,
    options: {
      mode: "book_note" | "atomic_card";
      groupBy?: "chapter" | "color";
      templateId?: string;
      cards?: AtomicCardDraft[];
    },
  ): Promise<ExportResult | null> {
    const book = await this.bookService.getBook(userId, bookId);
    if (!book) return null;

    const bookSlug = slugifyFilename(book.title);

    if (options.mode === "atomic_card") {
      const zip = new JSZip();
      const cards = options.cards ?? [];
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i]!;
        const cardFilename = `${slugifyFilename(card.title)}.md`;
        zip.file(cardFilename, renderAtomicCardMarkdown(card));
      }
      const buffer = await zip.generateAsync({ type: "nodebuffer" });
      return {
        contentType: "application/zip",
        filename: `${bookSlug}-cards.zip`,
        body: buffer,
      };
    }

    const prefs = await this.preferencesService.getPreferences(userId);
    const rawAnnotations = (await this.annotationService.listAnnotations(userId, bookId)) ?? [];

    let customTemplate: string | undefined;
    let imagePathPrefix = "assets/{{book_slug}}/";
    let groupBy = options.groupBy ?? "chapter";

    if (options.templateId) {
      const tplRows = await this.db
        .select()
        .from(exportTemplates)
        .where(and(eq(exportTemplates.userId, userId), eq(exportTemplates.id, options.templateId)))
        .limit(1);
      if (tplRows[0]) {
        customTemplate = tplRows[0].templateBody;
        imagePathPrefix = tplRows[0].imagePathPrefix;
        groupBy = options.groupBy ?? tplRows[0].groupBy;
      }
    }

    const imagesToZip: Array<{ relativePath: string; buffer: Buffer }> = [];
    let imageCounter = 0;

    const exportAnnotations: ExportAnnotationItem[] = [];
    for (const ann of rawAnnotations) {
      let imageRelativePath: string | null = null;
      if (ann.type === "pdf_crop" && ann.imageStorageKey) {
        const stored = await this.storage.get(ann.imageStorageKey);
        if (stored) {
          imageCounter += 1;
          const ext = ann.imageStorageKey.split(".").pop() ?? "png";
          imageRelativePath = buildRelativeImagePath(bookSlug, imageCounter, ext, imagePathPrefix);
          imagesToZip.push({ relativePath: imageRelativePath, buffer: stored.body });
        }
      }
      exportAnnotations.push({
        id: ann.id,
        type: ann.type,
        colorKey: ann.colorKey,
        chapterTitle: ann.chapterTitle,
        textQuote: ann.textQuote,
        noteMarkdown: ann.noteMarkdown,
        imageRelativePath,
      });
    }

    const date = new Date(this.clock.now()).toISOString().slice(0, 10);
    const markdown = renderBookNoteMarkdown({
      title: book.title,
      author: book.author,
      area: book.area,
      tags: book.tags,
      progressPercent: book.progressPercent,
      date,
      summaryMarkdown: book.summaryMarkdown,
      groupBy,
      palette: prefs.highlightPalette,
      annotations: exportAnnotations,
      customTemplate,
    });

    if (imagesToZip.length === 0) {
      return {
        contentType: "text/markdown; charset=utf-8",
        filename: `${bookSlug}.md`,
        body: markdown,
      };
    }

    const zip = new JSZip();
    zip.file(`${bookSlug}.md`, markdown);
    for (const img of imagesToZip) {
      zip.file(img.relativePath, img.buffer);
    }
    const zipBuffer = await zip.generateAsync({ type: "nodebuffer" });
    return {
      contentType: "application/zip",
      filename: `${bookSlug}.zip`,
      body: zipBuffer,
    };
  }
}
