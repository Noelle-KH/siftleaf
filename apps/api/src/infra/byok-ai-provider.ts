import type { AiChatMessage, AiProviderPort, DecryptedAiConfig } from "../domain/ports.js";

const OCR_SYSTEM_PROMPT =
  "Extract all readable text from this image accurately, preserving natural paragraph breaks with blank lines. Output only the extracted text without commentary.";

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function stripJsonCodeFence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match?.[1]?.trim() ?? trimmed;
}

async function* readSseLines(res: Response): AsyncIterable<string> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data: ")) {
          yield line.slice(6).trim();
        }
      }
    }
    if (buffer.startsWith("data: ")) {
      yield buffer.slice(6).trim();
    }
  } finally {
    reader.releaseLock();
  }
}

export class RealByokAiProvider implements AiProviderPort {
  constructor(private readonly fetchImpl: typeof fetch = globalThis.fetch) {}

  async testConnection(config: DecryptedAiConfig): Promise<boolean> {
    try {
      const text = await this.completeText([{ role: "user", content: "Reply with OK." }], config);
      return text.length > 0;
    } catch {
      return false;
    }
  }

  async completeText(messages: AiChatMessage[], config: DecryptedAiConfig): Promise<string> {
    if (config.provider === "gemini") {
      const base = stripTrailingSlash(
        config.baseUrl || "https://generativelanguage.googleapis.com/v1beta",
      );
      const url = `${base}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await this.fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
        }),
      });
      if (!res.ok) throw new Error(`Gemini API error (${res.status})`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return (data.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? "")
        .join("")
        .trim();
    }

    if (config.provider === "claude") {
      const base = stripTrailingSlash(config.baseUrl || "https://api.anthropic.com/v1");
      const system = messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n");
      const userMessages = messages
        .filter((m) => m.role !== "system")
        .map((m) => ({ role: m.role, content: m.content }));
      const res = await this.fetchImpl(`${base}/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: 2048,
          ...(system ? { system } : {}),
          messages: userMessages,
        }),
      });
      if (!res.ok) throw new Error(`Claude API error (${res.status})`);
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      return (data.content ?? [])
        .filter((c) => c.type === "text" && c.text)
        .map((c) => c.text!)
        .join("")
        .trim();
    }

    // OpenAI & OpenAI-compatible
    const base = stripTrailingSlash(config.baseUrl || "https://api.openai.com/v1");
    const res = await this.fetchImpl(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI API error (${res.status})`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return (data.choices?.[0]?.message?.content ?? "").trim();
  }

  async *streamChat(messages: AiChatMessage[], config: DecryptedAiConfig): AsyncIterable<string> {
    if (config.provider === "gemini") {
      const base = stripTrailingSlash(
        config.baseUrl || "https://generativelanguage.googleapis.com/v1beta",
      );
      const url = `${base}/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.apiKey)}`;
      const res = await this.fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
        }),
      });
      if (!res.ok) throw new Error(`Gemini stream error (${res.status})`);
      for await (const payload of readSseLines(res)) {
        if (!payload || payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const delta = (parsed.candidates?.[0]?.content?.parts ?? [])
            .map((p) => p.text ?? "")
            .join("");
          if (delta) yield delta;
        } catch {
          // Ignore malformed chunk
        }
      }
      return;
    }

    if (config.provider === "claude") {
      const text = await this.completeText(messages, config);
      if (text) yield text;
      return;
    }

    // OpenAI & OpenAI-compatible SSE stream
    const base = stripTrailingSlash(config.baseUrl || "https://api.openai.com/v1");
    const res = await this.fetchImpl(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        stream: true,
        messages,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI stream error (${res.status})`);
    for await (const payload of readSseLines(res)) {
      if (!payload || payload === "[DONE]") break;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch {
        // Ignore malformed chunk
      }
    }
  }

  async completeJson<T>(
    prompt: string,
    parse: (raw: unknown) => T,
    config: DecryptedAiConfig,
  ): Promise<T> {
    const rawText = await this.completeText(
      [
        {
          role: "system",
          content: "Return ONLY valid JSON matching the requested schema without markdown fences.",
        },
        { role: "user", content: prompt },
      ],
      config,
    );
    const parsed: unknown = JSON.parse(stripJsonCodeFence(rawText));
    return parse(parsed);
  }

  async extractTextFromImage(
    imageBase64: string,
    mimeType: string,
    config: DecryptedAiConfig,
  ): Promise<string> {
    if (config.provider === "gemini") {
      const base = stripTrailingSlash(
        config.baseUrl || "https://generativelanguage.googleapis.com/v1beta",
      );
      const url = `${base}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await this.fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: OCR_SYSTEM_PROMPT },
                { inline_data: { mime_type: mimeType, data: imageBase64 } },
              ],
            },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Gemini OCR error (${res.status})`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return (data.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? "")
        .join("")
        .trim();
    }

    if (config.provider === "claude") {
      const base = stripTrailingSlash(config.baseUrl || "https://api.anthropic.com/v1");
      const res = await this.fetchImpl(`${base}/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: 2048,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image",
                  source: { type: "base64", media_type: mimeType, data: imageBase64 },
                },
                { type: "text", text: OCR_SYSTEM_PROMPT },
              ],
            },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Claude OCR error (${res.status})`);
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      return (data.content ?? [])
        .filter((c) => c.type === "text" && c.text)
        .map((c) => c.text!)
        .join("")
        .trim();
    }

    // OpenAI & OpenAI-compatible Vision
    const base = stripTrailingSlash(config.baseUrl || "https://api.openai.com/v1");
    const res = await this.fetchImpl(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: OCR_SYSTEM_PROMPT },
              {
                type: "image_url",
                image_url: { url: `data:${mimeType};base64,${imageBase64}` },
              },
            ],
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI OCR error (${res.status})`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return (data.choices?.[0]?.message?.content ?? "").trim();
  }
}
