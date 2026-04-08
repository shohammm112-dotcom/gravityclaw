import { config } from "../config.js";

// ── Gemini Embedding ─────────────────────────────────────────────────
// Uses the native Gemini REST API (not OpenAI-compatible) so we get
// access to taskType which improves retrieval quality:
//   RETRIEVAL_DOCUMENT — for content being stored
//   RETRIEVAL_QUERY    — for search queries

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

type TaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export async function embed(
  text: string,
  taskType: TaskType = "RETRIEVAL_DOCUMENT"
): Promise<number[]> {
  const model = config.embeddingModel;
  const url = `${BASE_URL}/${model}:embedContent?key=${config.geminiApiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: `models/${model}`,
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: 768,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Embedding failed (${res.status}): ${body}`);
  }

  const data = await res.json();
  return data.embedding.values as number[];
}

/** Embed text for storage (documents, messages, facts). */
export function embedForStorage(text: string): Promise<number[]> {
  return embed(text, "RETRIEVAL_DOCUMENT");
}

/** Embed text for search queries. */
export function embedForQuery(text: string): Promise<number[]> {
  return embed(text, "RETRIEVAL_QUERY");
}
