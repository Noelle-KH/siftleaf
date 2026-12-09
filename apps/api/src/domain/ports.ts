export interface OAuthProfile {
  googleSub: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface OAuthVerifierPort {
  buildAuthorizationUrl(params: { state: string; codeChallenge: string }): string;
  exchangeCode(params: { code: string; codeVerifier: string }): Promise<OAuthProfile>;
}

export interface ClockPort {
  now(): number;
}

export const SystemClock: ClockPort = {
  now: () => Date.now(),
};

export interface StoredObject {
  body: Buffer;
  contentType: string;
  size: number;
}

export interface StoragePort {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  getRange(key: string, start: number, end: number): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
}

export interface DecryptedAiConfig {
  provider: "openai" | "gemini" | "claude" | "openai_compatible";
  baseUrl: string | null;
  model: string;
  apiKey: string;
}

export interface AiChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AiProviderPort {
  testConnection(config: DecryptedAiConfig): Promise<boolean>;
  streamChat(messages: AiChatMessage[], config: DecryptedAiConfig): AsyncIterable<string>;
  completeText(messages: AiChatMessage[], config: DecryptedAiConfig): Promise<string>;
  completeJson<T>(
    prompt: string,
    parse: (raw: unknown) => T,
    config: DecryptedAiConfig,
  ): Promise<T>;
  extractTextFromImage(
    imageBase64: string,
    mimeType: string,
    config: DecryptedAiConfig,
  ): Promise<string>;
}

export interface QuotaGuardPort {
  check(userId: string): Promise<{ allowed: boolean; billingSource: "byok" | "platform_quota" }>;
}

export const ByokQuotaGuard: QuotaGuardPort = {
  check: async () => ({ allowed: true, billingSource: "byok" }),
};
