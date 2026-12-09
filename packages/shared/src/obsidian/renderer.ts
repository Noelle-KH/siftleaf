import type { HighlightColorDefinition, HighlightColorKey } from "../constants/design-tokens.js";
import type { AtomicCardDraft } from "../schemas/ai.js";

const YAML_SPECIAL_PATTERN = /[:#"'\n\r{}[\],&*!?|>%@`]|^\s|\s$/;

export function escapeYamlString(value: string): string {
  if (!value) return '""';
  if (YAML_SPECIAL_PATTERN.test(value)) {
    const escaped = value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n");
    return `"${escaped}"`;
  }
  return value;
}

export function slugifyFilename(text: string): string {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "untitled";
}

export function buildRelativeImagePath(
  bookSlug: string,
  index: number,
  ext = "png",
  prefixTemplate = "assets/{{book_slug}}/",
): string {
  const normalizedPrefix = prefixTemplate
    .replace(/\{\{\s*book_slug\s*\}\}/g, bookSlug)
    .replace(/^\/+/, "")
    .replace(/\/?$/, "/");
  const padded = String(index).padStart(2, "0");
  return `${normalizedPrefix}fig-${padded}.${ext}`;
}

export interface ExportAnnotationItem {
  id: string;
  type: "highlight" | "pdf_crop";
  colorKey: HighlightColorKey;
  chapterTitle: string | null;
  textQuote: string | null;
  noteMarkdown: string | null;
  imageRelativePath: string | null;
}

export interface BookNoteRenderInput {
  title: string;
  author: string;
  area: string | null;
  tags: readonly string[];
  progressPercent: number;
  date: string;
  summaryMarkdown: string | null;
  groupBy: "chapter" | "color";
  palette: readonly HighlightColorDefinition[];
  annotations: readonly ExportAnnotationItem[];
  customTemplate?: string;
}

function renderAnnotationBlock(item: ExportAnnotationItem, colorLabel: string): string {
  const lines: string[] = [];
  if (item.type === "pdf_crop" && item.imageRelativePath) {
    lines.push(`> [!tip] ${colorLabel}`);
    lines.push(`> ![](${item.imageRelativePath})`);
  } else if (item.textQuote) {
    lines.push(`> [!tip] ${colorLabel}`);
    for (const qLine of item.textQuote.split(/\r?\n/)) {
      lines.push(`> ${qLine}`);
    }
  }
  if (item.noteMarkdown?.trim()) {
    lines.push("");
    lines.push(item.noteMarkdown.trim());
  }
  return lines.join("\n");
}

function renderGroupedHighlights(
  annotations: readonly ExportAnnotationItem[],
  groupBy: "chapter" | "color",
  palette: readonly HighlightColorDefinition[],
): string {
  const labelMap = new Map<HighlightColorKey, string>(
    palette.map((item) => [item.key, item.label]),
  );

  const groups = new Map<string, ExportAnnotationItem[]>();
  for (const ann of annotations) {
    const groupName =
      groupBy === "color"
        ? (labelMap.get(ann.colorKey) ?? ann.colorKey)
        : ann.chapterTitle?.trim() || "未分類章節";
    const list = groups.get(groupName) ?? [];
    list.push(ann);
    groups.set(groupName, list);
  }

  const sections: string[] = [];
  for (const [groupName, items] of groups.entries()) {
    sections.push(`### ${groupName}`);
    sections.push("");
    for (const item of items) {
      const colorLabel = labelMap.get(item.colorKey) ?? item.colorKey;
      sections.push(renderAnnotationBlock(item, colorLabel));
      sections.push("");
    }
  }

  return sections.join("\n").trim();
}

export const DEFAULT_BOOK_NOTE_TEMPLATE = `---
title: {{yaml_title}}
author: {{yaml_author}}
tags: [{{yaml_tags}}]
area: {{yaml_area}}
source: Siftleaf
progress: {{progress}}%
date: {{date}}
---

# {{title}}

領域：[[{{area}}]]

## 整書總結

{{summary}}

## 劃線與筆記

{{highlights}}

## 復盤與可拆成卡片的洞見

- `;

export function renderBookNoteMarkdown(input: BookNoteRenderInput): string {
  const area = input.area?.trim() || "Reading";
  const highlightsMd = renderGroupedHighlights(input.annotations, input.groupBy, input.palette);
  const summaryMd = input.summaryMarkdown?.trim() || "_尚無整書總結_";
  const yamlTags = input.tags.map((t) => escapeYamlString(t)).join(", ");

  const vars: Record<string, string> = {
    title: input.title,
    author: input.author || "Unknown",
    area,
    date: input.date,
    progress: String(Math.round(input.progressPercent)),
    summary: summaryMd,
    highlights: highlightsMd || "_尚無劃線筆記_",
    yaml_title: escapeYamlString(input.title),
    yaml_author: escapeYamlString(input.author || "Unknown"),
    yaml_area: escapeYamlString(area),
    yaml_tags: yamlTags,
  };

  const template = input.customTemplate ?? DEFAULT_BOOK_NOTE_TEMPLATE;
  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_match, key: string) => {
    return vars[key] ?? "";
  });
}

export function renderAtomicCardMarkdown(card: AtomicCardDraft): string {
  const yamlTags = card.tags.map((t) => escapeYamlString(t)).join(", ");
  const links =
    card.relatedLinks.length > 0 ? card.relatedLinks.map((l) => `- ${l}`).join("\n") : "- ";

  return [
    "---",
    `tags: [${yamlTags}]`,
    "---",
    "",
    `# ${card.title}`,
    "",
    "## 核心觀點",
    "",
    card.coreInsight,
    "",
    "## 延伸連結",
    "",
    links,
    "",
    "## 來源",
    "",
    card.source,
    "",
  ].join("\n");
}
