import { getSupabase } from "./client.js";
import { embedForQuery } from "./embed.js";
import { getRecentEpisodes, getRecentEpisodesGlobal, getAllCoreMemory } from "./store.js";
import type { MemoryContext, SearchResult } from "./types.js";

// ── Hybrid Search ────────────────────────────────────────────────────

async function searchEpisodes(
  query: string,
  limit = 5
): Promise<SearchResult[]> {
  const db = getSupabase();
  if (!db) return [];

  let queryEmbedding: number[];
  try {
    queryEmbedding = await embedForQuery(query);
  } catch {
    return [];
  }

  const { data, error } = await db.rpc("search_episodes", {
    query_embedding: `[${queryEmbedding.join(",")}]`,
    query_text: query,
    match_count: limit,
  });

  if (error) {
    console.error("❌ Episode search failed:", error.message);
    return [];
  }

  return data as SearchResult[];
}

async function searchFacts(
  query: string,
  limit = 5
): Promise<SearchResult[]> {
  const db = getSupabase();
  if (!db) return [];

  let queryEmbedding: number[];
  try {
    queryEmbedding = await embedForQuery(query);
  } catch {
    return [];
  }

  const { data, error } = await db.rpc("search_facts", {
    query_embedding: `[${queryEmbedding.join(",")}]`,
    query_text: query,
    match_count: limit,
  });

  if (error) {
    console.error("❌ Fact search failed:", error.message);
    return [];
  }

  return data as SearchResult[];
}

// ── Memory Context Assembly ──────────────────────────────────────────
// Builds the full memory context for a given user message.
// This is the main retrieval function used before each LLM call.

export async function assembleMemoryContext(
  userMessage: string,
  sessionId: string
): Promise<MemoryContext> {
  // Run all retrievals in parallel
  const [coreMemory, relevantFacts, relevantEpisodes, sessionMessages, globalMessages] =
    await Promise.all([
      getAllCoreMemory(),
      searchFacts(userMessage, 5),
      searchEpisodes(userMessage, 5),
      getRecentEpisodes(sessionId, 10),
      getRecentEpisodesGlobal(20),
    ]);

  // Use session messages if available, otherwise fall back to global recent messages
  // This ensures conversation continuity even after a 30min session gap
  const recentMessages = sessionMessages.length > 0 ? sessionMessages : globalMessages;

  return { coreMemory, relevantFacts, relevantEpisodes, recentMessages };
}

// ── Format Memory for System Prompt ──────────────────────────────────

export function formatMemoryContext(ctx: MemoryContext): string {
  const sections: string[] = [];

  // Core identity (always included)
  if (ctx.coreMemory.length > 0) {
    const entries = ctx.coreMemory
      .map((m) => `- **${m.key}**: ${m.value}`)
      .join("\n");
    sections.push(`## Core Memory\n${entries}`);
  }

  // Known facts
  if (ctx.relevantFacts.length > 0) {
    const entries = ctx.relevantFacts
      .map((f) => `- ${f.content}${f.category ? ` [${f.category}]` : ""}`)
      .join("\n");
    sections.push(`## Relevant Facts\n${entries}`);
  }

  // Past conversations (deduplicated from current session)
  const recentIds = new Set(ctx.recentMessages.map((m) => m.id));
  const pastEpisodes = ctx.relevantEpisodes.filter((e) => !recentIds.has(e.id));
  if (pastEpisodes.length > 0) {
    const entries = pastEpisodes
      .map((e) => {
        const date = new Date(e.created_at).toLocaleDateString();
        return `- [${date}] ${e.role}: ${e.content.slice(0, 200)}${e.content.length > 200 ? "..." : ""}`;
      })
      .join("\n");
    sections.push(`## Relevant Past Conversations\n${entries}`);
  }

  // Current session messages
  if (ctx.recentMessages.length > 0) {
    const entries = ctx.recentMessages
      .map((m) => `${m.role === "user" ? "User" : "You"}: ${m.content.slice(0, 300)}${m.content.length > 300 ? "..." : ""}`)
      .join("\n");
    sections.push(`## Current Conversation\n${entries}`);
  }

  if (sections.length === 0) return "";

  return `\n\n---\n# Memory\nYou have access to memory from past conversations. Use it naturally — reference things the user has told you before. Never say "according to my memory" — just know it.\n\n${sections.join("\n\n")}`;
}
