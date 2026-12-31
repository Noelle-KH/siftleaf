import { z } from "zod";

export const BOOK_FORMATS = ["epub", "pdf"] as const;
export const BookFormatSchema = z.enum(BOOK_FORMATS);
export type BookFormat = z.infer<typeof BookFormatSchema>;

export const BOOK_STATUSES = ["inbox", "later", "archive"] as const;
export const BookStatusSchema = z.enum(BOOK_STATUSES);
export type BookStatus = z.infer<typeof BookStatusSchema>;

export const BookSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  author: z.string(),
  format: BookFormatSchema,
  status: BookStatusSchema,
  area: z.string().nullable(),
  tags: z.array(z.string()),
  fileSizeBytes: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative().nullable(),
  hasCover: z.boolean().optional(),
  isStarred: z.boolean().optional(),
  progressPercent: z.number().min(0).max(100),
  lastLocation: z.string().nullable(),
  summaryMarkdown: z.string().nullable(),
  lastReadAt: z.string().nullable(),
  createdAt: z.string(),
});
export type Book = z.infer<typeof BookSchema>;

export const UpdateBookInputSchema = z
  .object({
    title: z.string().trim().min(1).max(300).optional(),
    author: z.string().trim().max(200).optional(),
    status: BookStatusSchema.optional(),
    area: z.string().trim().max(120).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    isStarred: z.boolean().optional(),
    summaryMarkdown: z.string().nullable().optional(),
  })
  .strict();
export type UpdateBookInput = z.infer<typeof UpdateBookInputSchema>;

export const UpdateProgressInputSchema = z
  .object({
    progressPercent: z.number().min(0).max(100),
    lastLocation: z.string().min(1).max(1000),
  })
  .strict();
export type UpdateProgressInput = z.infer<typeof UpdateProgressInputSchema>;

export const RecordReadingSessionInputSchema = z
  .object({
    bookId: z.string().min(1),
    startedAt: z.number().int().nonnegative(),
    endedAt: z.number().int().nonnegative(),
    durationSeconds: z.number().int().positive(),
  })
  .strict();
export type RecordReadingSessionInput = z.infer<typeof RecordReadingSessionInputSchema>;

export const StatsRangeSchema = z.enum(["week", "month", "all"]);
export type StatsRange = z.infer<typeof StatsRangeSchema>;

export const ReadingStatsSchema = z.object({
  todaySeconds: z.number().int().nonnegative(),
  weekSeconds: z.number().int().nonnegative(),
  monthSeconds: z.number().int().nonnegative(),
  totalSeconds: z.number().int().nonnegative(),
  completedBooksCount: z.number().int().nonnegative(),
  totalBooksCount: z.number().int().nonnegative(),
});
export type ReadingStats = z.infer<typeof ReadingStatsSchema>;

export const AiUsageStatsSchema = z.object({
  todayPromptTokens: z.number().int().nonnegative(),
  todayCompletionTokens: z.number().int().nonnegative(),
  monthPromptTokens: z.number().int().nonnegative(),
  monthCompletionTokens: z.number().int().nonnegative(),
  totalPromptTokens: z.number().int().nonnegative(),
  totalCompletionTokens: z.number().int().nonnegative(),
  totalRequests: z.number().int().nonnegative(),
});
export type AiUsageStats = z.infer<typeof AiUsageStatsSchema>;
