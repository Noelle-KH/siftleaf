import { describe, expect, it } from "vitest";
import { chunkTextByTokens, estimateTokens } from "./chunking.js";
import {
  AiProviderTypeSchema,
  AtomicCardDraftSchema,
  UpsertAiConfigInputSchema,
} from "../schemas/ai.js";

describe("M4 AI Map-Reduce chunking & schemas", () => {
  it("estimates tokens and splits long text into chunks within maxTokens", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("hello world")).toBeGreaterThan(0);

    const paragraph = "A".repeat(200);
    const longText = [paragraph, paragraph, paragraph, paragraph].join("\n\n");
    const chunks = chunkTextByTokens(longText, 80);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(estimateTokens(chunk)).toBeLessThanOrEqual(80);
    }

    // Empty input returns empty array
    expect(chunkTextByTokens("   ", 100)).toEqual([]);
  });

  it("validates AI config and atomic card draft schemas", () => {
    expect(AiProviderTypeSchema.parse("openai")).toBe("openai");
    expect(AiProviderTypeSchema.parse("gemini")).toBe("gemini");
    expect(() => AiProviderTypeSchema.parse("unknown")).toThrow();

    const cfg = UpsertAiConfigInputSchema.parse({
      provider: "openai",
      model: "gpt-4o-mini",
      apiKey: "sk-proj-1234567890abcdef",
    });
    expect(cfg.model).toBe("gpt-4o-mini");

    const card = AtomicCardDraftSchema.parse({
      title: "Kelly Criterion Position Sizing",
      tags: ["finance", "risk"],
      coreInsight: "Optimal bet sizing balances growth rate against drawdown.",
      relatedLinks: ["[[Finance & Trading]]"],
      source: "Quantitative Trading — Ch. 6",
    });
    expect(card.title).toContain("Kelly");
  });
});
