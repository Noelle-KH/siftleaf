import { z } from "zod";

export const AI_PROVIDER_TYPES = ["openai", "gemini", "claude", "openai_compatible"] as const;
export const AiProviderTypeSchema = z.enum(AI_PROVIDER_TYPES);
export type AiProviderType = z.infer<typeof AiProviderTypeSchema>;

export const UpsertAiConfigInputSchema = z
  .object({
    provider: AiProviderTypeSchema,
    baseUrl: z.string().url().nullable().optional(),
    model: z.string().trim().min(1).max(120),
    apiKey: z.string().trim().min(1).max(500),
  })
  .strict();
export type UpsertAiConfigInput = z.infer<typeof UpsertAiConfigInputSchema>;

export const MaskedAiConfigSchema = z.object({
  id: z.string(),
  provider: AiProviderTypeSchema,
  baseUrl: z.string().nullable(),
  model: z.string(),
  maskedApiKey: z.string(),
  isActive: z.boolean(),
});
export type MaskedAiConfig = z.infer<typeof MaskedAiConfigSchema>;

export const AiAssistInputSchema = z
  .object({
    mode: z.enum(["explain", "translate", "ask"]),
    selection: z.string().trim().min(1).max(8000),
    question: z.string().trim().max(2000).optional(),
    bookTitle: z.string().trim().max(300).optional(),
  })
  .strict();
export type AiAssistInput = z.infer<typeof AiAssistInputSchema>;

export const AiSummarizeInputSchema = z
  .object({
    scope: z.enum(["chapter", "book"]),
    title: z.string().trim().min(1).max(300),
    content: z.string().trim().min(1),
    maxChunkTokens: z.number().int().min(50).max(32000).optional(),
  })
  .strict();
export type AiSummarizeInput = z.infer<typeof AiSummarizeInputSchema>;

export const AtomicCardDraftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  tags: z.array(z.string().trim().min(1)).default([]),
  coreInsight: z.string().trim().min(1),
  relatedLinks: z.array(z.string()).default([]),
  source: z.string().trim().min(1),
});
export type AtomicCardDraft = z.infer<typeof AtomicCardDraftSchema>;

export const AiSynthesizeInputSchema = z
  .object({
    mode: z.enum(["structured_notes", "atomic_cards"]),
    bookTitle: z.string().trim().min(1).max(300),
    area: z.string().trim().max(120).nullable().optional(),
    highlights: z
      .array(
        z.object({
          quote: z.string().min(1),
          note: z.string().nullable().optional(),
          chapter: z.string().nullable().optional(),
        }),
      )
      .min(1),
  })
  .strict();
export type AiSynthesizeInput = z.infer<typeof AiSynthesizeInputSchema>;
