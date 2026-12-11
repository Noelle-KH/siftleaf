function parseSseLine(line: string): { done?: boolean; delta?: string } {
  if (!line.startsWith("data: ")) return {};
  const payload = line.slice(6).trim();
  if (payload === "[DONE]") return { done: true };
  try {
    const parsed = JSON.parse(payload) as { delta?: string };
    return parsed.delta ? { delta: parsed.delta } : {};
  } catch {
    return {};
  }
}

/**
 * Consumes a Server-Sent Events (`text/event-stream`) HTTP response progressively
 * using ReadableStream + TextDecoder, invoking `onDelta` for each streamed text chunk.
 */
export async function consumeSseResponse(
  res: Response,
  onDelta?: (delta: string) => void,
): Promise<string> {
  const parts: string[] = [];

  if (!res.body || typeof res.body.getReader !== "function") {
    const raw = await res.text();
    for (const line of raw.split(/\r?\n/)) {
      const parsed = parseSseLine(line);
      if (parsed.done) break;
      if (parsed.delta) {
        parts.push(parsed.delta);
        onDelta?.(parsed.delta);
      }
    }
    return parts.join("");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;

  try {
    while (!finished) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const parsed = parseSseLine(line);
        if (parsed.done) {
          finished = true;
          break;
        }
        if (parsed.delta) {
          parts.push(parsed.delta);
          onDelta?.(parsed.delta);
        }
      }
    }

    if (!finished && buffer.trim()) {
      const parsed = parseSseLine(buffer.trim());
      if (parsed.delta) {
        parts.push(parsed.delta);
        onDelta?.(parsed.delta);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return parts.join("");
}
