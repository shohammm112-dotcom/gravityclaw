import { getSupabase } from "./client.js";
import { storeEpisode, getSessionId, getRecentEpisodes } from "./store.js";
import { assembleMemoryContext, formatMemoryContext } from "./retrieve.js";
import { processConversation } from "./extract.js";

// ── Memory Public API ────────────────────────────────────────────────
// Clean interface used by bot.ts and agent.ts.

export { upsertCoreMemory, getAllCoreMemory, getSessionId } from "./store.js";
export { formatMemoryContext } from "./retrieve.js";
export type { MemoryContext } from "./types.js";

/** Check if the memory system is available. */
export function isMemoryEnabled(): boolean {
  return getSupabase() !== null;
}

/** Store a message and return its episode ID. */
export async function storeMessage(
  role: "user" | "assistant",
  content: string,
  chatId: number
): Promise<string | null> {
  const sessionId = getSessionId(chatId);
  return storeEpisode(role, content, sessionId);
}

/** Retrieve formatted memory context for injection into the system prompt. */
export async function getMemoryContextString(
  userMessage: string,
  chatId: number
): Promise<string> {
  const sessionId = getSessionId(chatId);
  const ctx = await assembleMemoryContext(userMessage, sessionId);
  return formatMemoryContext(ctx);
}

/** Background fact extraction after each exchange (fire-and-forget). */
export function triggerFactExtraction(chatId: number, lastEpisodeId?: string): void {
  const sessionId = getSessionId(chatId);

  // Non-blocking: run in background, log errors but don't throw
  getRecentEpisodes(sessionId, 10)
    .then((messages) => processConversation(messages, lastEpisodeId))
    .catch((err) => console.error("⚠️  Background fact extraction error:", err));
}
