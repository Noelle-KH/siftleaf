import type { AiChatMessage, AiProviderPort, DecryptedAiConfig } from "../domain/ports.js";

export class FakeAiProvider implements AiProviderPort {
  public callCount = 0;

  async testConnection(config: DecryptedAiConfig): Promise<boolean> {
    this.callCount += 1;
    return Boolean(config.apiKey && config.model);
  }

  async *streamChat(messages: AiChatMessage[], config: DecryptedAiConfig): AsyncIterable<string> {
    this.callCount += 1;
    const last = messages.at(-1)?.content ?? "";
    yield `[${config.model}] `;
    yield `Insight: ${last.slice(0, 40)}`;
  }

  async completeText(messages: AiChatMessage[], config: DecryptedAiConfig): Promise<string> {
    this.callCount += 1;
    const last = messages.at(-1)?.content ?? "";
    return `[${config.model} summary] ${last.slice(0, 60)}`;
  }

  async completeJson<T>(
    _prompt: string,
    parse: (raw: unknown) => T,
    _config: DecryptedAiConfig,
  ): Promise<T> {
    this.callCount += 1;
    return parse({
      cards: [
        {
          title: "Half-Kelly Position Sizing",
          tags: ["finance", "risk"],
          coreInsight: "Using Half-Kelly reduces portfolio variance while preserving strong CAGR.",
          relatedLinks: ["[[Finance & Trading]]"],
          source: "Quantitative Trading — Ch. 6",
        },
      ],
    });
  }

  async extractTextFromImage(
    imageBase64: string,
    _mimeType: string,
    config: DecryptedAiConfig,
  ): Promise<string> {
    this.callCount += 1;
    return `[${config.model} OCR] Extracted text from PDF crop (${imageBase64.length} base64 chars).`;
  }
}
