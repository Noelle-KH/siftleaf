/**
 * Conservative cross-language token estimator (~3 chars per token for mixed CJK/English).
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.ceil(trimmed.length / 3);
}

/**
 * Splits long text into chunks that stay within maxTokens for Map-Reduce summarization.
 */
export function chunkTextByTokens(text: string, maxTokens: number): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const maxChars = Math.max(3, maxTokens * 3);
  const paragraphs = trimmed
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let i = 0; i < para.length; i += maxChars) {
        chunks.push(para.slice(i, i + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${para}` : para;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = para;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}
