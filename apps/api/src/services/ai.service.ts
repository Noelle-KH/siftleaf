import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  AtomicCardDraftSchema,
  chunkTextByTokens,
  estimateTokens,
  UpsertAiConfigInputSchema,
  type AiAssistInput,
  type AiSummarizeInput,
  type AiSynthesizeInput,
  type AtomicCardDraft,
  type MaskedAiConfig,
  type UpsertAiConfigInput,
} from "@siftleaf/shared";
import type { AppDatabase } from "../db/client.js";
import { aiUsageLedger, userAiConfigs } from "../db/schema.js";
import {
  ByokQuotaGuard,
  SystemClock,
  type AiProviderPort,
  type ClockPort,
  type DecryptedAiConfig,
  type QuotaGuardPort,
} from "../domain/ports.js";
import { decryptSecret, encryptSecret, maskSecret } from "../domain/security.js";

const CardsResponseSchema = z.object({
  cards: z.array(AtomicCardDraftSchema).min(1),
});

export class AiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: "AI_NOT_CONFIGURED" | "QUOTA_EXCEEDED",
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export class AiService {
  constructor(
    private readonly db: AppDatabase,
    private readonly provider: AiProviderPort,
    private readonly masterEncryptionKey: string,
    private readonly quotaGuard: QuotaGuardPort = ByokQuotaGuard,
    private readonly clock: ClockPort = SystemClock,
  ) {}

  async getConfig(userId: string): Promise<MaskedAiConfig | null> {
    const rows = await this.db
      .select()
      .from(userAiConfigs)
      .where(eq(userAiConfigs.userId, userId))
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    const plaintext = decryptSecret(
      { ciphertext: row.encryptedApiKey, iv: row.iv, authTag: row.authTag },
      this.masterEncryptionKey,
    );

    return {
      id: row.id,
      provider: row.provider,
      baseUrl: row.baseUrl,
      model: row.model,
      maskedApiKey: maskSecret(plaintext),
      isActive: row.isActive,
    };
  }

  async upsertConfig(userId: string, input: UpsertAiConfigInput): Promise<MaskedAiConfig> {
    const validated = UpsertAiConfigInputSchema.parse(input);
    const encrypted = encryptSecret(validated.apiKey, this.masterEncryptionKey);
    const nowIso = new Date(this.clock.now()).toISOString();

    const existing = await this.db
      .select({ id: userAiConfigs.id })
      .from(userAiConfigs)
      .where(eq(userAiConfigs.userId, userId))
      .limit(1);

    let id = existing[0]?.id;
    if (id) {
      await this.db
        .update(userAiConfigs)
        .set({
          provider: validated.provider,
          baseUrl: validated.baseUrl ?? null,
          model: validated.model,
          encryptedApiKey: encrypted.ciphertext,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
          isActive: true,
        })
        .where(eq(userAiConfigs.userId, userId));
    } else {
      id = randomUUID();
      await this.db.insert(userAiConfigs).values({
        id,
        userId,
        provider: validated.provider,
        baseUrl: validated.baseUrl ?? null,
        model: validated.model,
        encryptedApiKey: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        isActive: true,
        createdAt: nowIso,
      });
    }

    return {
      id,
      provider: validated.provider,
      baseUrl: validated.baseUrl ?? null,
      model: validated.model,
      maskedApiKey: maskSecret(validated.apiKey),
      isActive: true,
    };
  }

  private async loadDecryptedConfig(userId: string): Promise<DecryptedAiConfig> {
    const rows = await this.db
      .select()
      .from(userAiConfigs)
      .where(eq(userAiConfigs.userId, userId))
      .limit(1);
    const row = rows[0];
    if (!row || !row.isActive) {
      throw new AiError(422, "AI_NOT_CONFIGURED", "Please configure your BYOK API key first");
    }

    const apiKey = decryptSecret(
      { ciphertext: row.encryptedApiKey, iv: row.iv, authTag: row.authTag },
      this.masterEncryptionKey,
    );

    return {
      provider: row.provider,
      baseUrl: row.baseUrl,
      model: row.model,
      apiKey,
    };
  }

  private async recordUsage(
    userId: string,
    billingSource: "byok" | "platform_quota",
    config: DecryptedAiConfig,
    feature: string,
    promptTokens: number,
    completionTokens: number,
  ): Promise<void> {
    await this.db.insert(aiUsageLedger).values({
      id: randomUUID(),
      userId,
      billingSource,
      provider: config.provider,
      model: config.model,
      feature,
      promptTokens,
      completionTokens,
      createdAt: new Date(this.clock.now()).toISOString(),
    });
  }

  async testConnection(userId: string): Promise<boolean> {
    const config = await this.loadDecryptedConfig(userId);
    return this.provider.testConnection(config);
  }

  async *streamAssist(userId: string, input: AiAssistInput): AsyncIterable<string> {
    const config = await this.loadDecryptedConfig(userId);
    const quota = await this.quotaGuard.check(userId);
    if (!quota.allowed) {
      throw new AiError(429, "QUOTA_EXCEEDED", "AI usage quota exceeded");
    }

    const userPrompt =
      input.mode === "ask" && input.question
        ? `${input.question}\n\nExcerpt:\n${input.selection}`
        : `[${input.mode}] ${input.selection}`;

    let output = "";
    for await (const chunk of this.provider.streamChat(
      [
        { role: "system", content: "You are Siftleaf reading assistant." },
        { role: "user", content: userPrompt },
      ],
      config,
    )) {
      output += chunk;
      yield chunk;
    }

    await this.recordUsage(
      userId,
      quota.billingSource,
      config,
      `assist:${input.mode}`,
      estimateTokens(userPrompt),
      estimateTokens(output),
    );
  }

  async *streamSummarize(userId: string, input: AiSummarizeInput): AsyncIterable<string> {
    const config = await this.loadDecryptedConfig(userId);
    const quota = await this.quotaGuard.check(userId);
    if (!quota.allowed) {
      throw new AiError(429, "QUOTA_EXCEEDED", "AI usage quota exceeded");
    }

    const maxChunkTokens = input.maxChunkTokens ?? 3000;
    const chunks = chunkTextByTokens(input.content, maxChunkTokens);
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;

    if (chunks.length <= 1) {
      const prompt = `Summarize ${input.scope} "${input.title}":\n\n${chunks[0] ?? input.content}`;
      totalPromptTokens += estimateTokens(prompt);
      let output = "";
      for await (const delta of this.provider.streamChat(
        [{ role: "user", content: prompt }],
        config,
      )) {
        output += delta;
        yield delta;
      }
      totalCompletionTokens += estimateTokens(output);
    } else {
      // Map phase: summarize each chunk
      const partials: string[] = [];
      for (const chunk of chunks) {
        const mapPrompt = `Extract key points from section of "${input.title}":\n\n${chunk}`;
        totalPromptTokens += estimateTokens(mapPrompt);
        const partial = await this.provider.completeText(
          [{ role: "user", content: mapPrompt }],
          config,
        );
        totalCompletionTokens += estimateTokens(partial);
        partials.push(partial);
      }

      // Reduce phase: stream final unified summary
      const reducePrompt = `Synthesize these section summaries for "${input.title}":\n\n${partials.join("\n\n")}`;
      totalPromptTokens += estimateTokens(reducePrompt);
      let finalOut = "";
      for await (const delta of this.provider.streamChat(
        [{ role: "user", content: reducePrompt }],
        config,
      )) {
        finalOut += delta;
        yield delta;
      }
      totalCompletionTokens += estimateTokens(finalOut);
    }

    await this.recordUsage(
      userId,
      quota.billingSource,
      config,
      `summarize:${input.scope}`,
      totalPromptTokens,
      totalCompletionTokens,
    );
  }

  async synthesize(
    userId: string,
    input: AiSynthesizeInput,
  ): Promise<{ markdown?: string; cards?: AtomicCardDraft[] }> {
    const config = await this.loadDecryptedConfig(userId);
    const quota = await this.quotaGuard.check(userId);
    if (!quota.allowed) {
      throw new AiError(429, "QUOTA_EXCEEDED", "AI usage quota exceeded");
    }

    const prompt = [
      `Book: ${input.bookTitle}`,
      input.area ? `Area: ${input.area}` : "",
      ...input.highlights.map((h, i) => `${i + 1}. "${h.quote}" (${h.note ?? ""})`),
    ]
      .filter(Boolean)
      .join("\n");

    if (input.mode === "atomic_cards") {
      const result = await this.provider.completeJson(
        prompt,
        (raw) => CardsResponseSchema.parse(raw),
        config,
      );
      await this.recordUsage(
        userId,
        quota.billingSource,
        config,
        "synthesize:atomic_cards",
        estimateTokens(prompt),
        estimateTokens(JSON.stringify(result.cards)),
      );
      return { cards: result.cards };
    }

    const markdown = await this.provider.completeText([{ role: "user", content: prompt }], config);
    await this.recordUsage(
      userId,
      quota.billingSource,
      config,
      "synthesize:structured_notes",
      estimateTokens(prompt),
      estimateTokens(markdown),
    );
    return { markdown };
  }

  async ocrImage(userId: string, imageBuffer: Buffer, mimeType: string): Promise<{ text: string }> {
    const config = await this.loadDecryptedConfig(userId);
    const quota = await this.quotaGuard.check(userId);
    if (!quota.allowed) {
      throw new AiError(429, "QUOTA_EXCEEDED", "AI usage quota exceeded");
    }

    const base64 = imageBuffer.toString("base64");
    const text = await this.provider.extractTextFromImage(base64, mimeType, config);
    await this.recordUsage(
      userId,
      quota.billingSource,
      config,
      "ocr:pdf_crop",
      Math.max(100, Math.ceil(imageBuffer.length / 100)),
      estimateTokens(text),
    );
    return { text };
  }
}
