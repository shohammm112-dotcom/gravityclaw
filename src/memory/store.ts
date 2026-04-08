import { getSupabase } from "./client.js";
import { embedForStorage } from "./embed.js";
import type { Episode, CoreMemoryEntry } from "./types.js";

// ── Session Management ───────────────────────────────────────────────
// Groups messages into sessions by chat + time window.
// New session starts after 30 minutes of inactivity.

const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const sessions = new Map<number, { id: string; lastActivity: number }>();

export function getSessionId(chatId: number): string {
  const existing = sessions.get(chatId);
  const now = Date.now();

  if (existing && now - existing.lastActivity < SESSION_TIMEOUT_MS) {
    existing.lastActivity = now;
    return existing.id;
  }

  const newId = crypto.randomUUID();
  sessions.set(chatId, { id: newId, lastActivity: now });
  return newId;
}

// ── Episode Storage ──────────────────────────────────────────────────

export async function storeEpisode(
  role: "user" | "assistant",
  content: string,
  sessionId: string
): Promise<string | null> {
  const db = getSupabase();
  if (!db) return null;

  let embedding: number[] | null = null;
  try {
    embedding = await embedForStorage(content);
  } catch (err) {
    console.error("⚠️  Embedding failed, storing without vector:", err);
  }

  const { data, error } = await db
    .from("episodes")
    .insert({
      session_id: sessionId,
      role,
      content,
      embedding: embedding ? `[${embedding.join(",")}]` : null,
    })
    .select("id")
    .single();

  if (error) {
    console.error("❌ Failed to store episode:", error.message);
    return null;
  }

  return data.id;
}

// ── Recent Episodes ──────────────────────────────────────────────────

export async function getRecentEpisodes(
  sessionId: string,
  limit = 10
): Promise<Episode[]> {
  const db = getSupabase();
  if (!db) return [];

  const { data, error } = await db
    .from("episodes")
    .select("id, session_id, role, content, created_at")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("❌ Failed to fetch recent episodes:", error.message);
    return [];
  }

  return data as Episode[];
}

/** Fetch the most recent messages across all sessions (for conversation continuity). */
export async function getRecentEpisodesGlobal(
  limit = 20
): Promise<Episode[]> {
  const db = getSupabase();
  if (!db) return [];

  const { data, error } = await db
    .from("episodes")
    .select("id, session_id, role, content, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("❌ Failed to fetch recent global episodes:", error.message);
    return [];
  }

  // Reverse to chronological order
  return (data as Episode[]).reverse();
}

// ── Core Memory ──────────────────────────────────────────────────────

export async function upsertCoreMemory(
  key: string,
  value: string
): Promise<void> {
  const db = getSupabase();
  if (!db) return;

  const { error } = await db
    .from("core_memory")
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) {
    console.error("❌ Failed to upsert core memory:", error.message);
  }
}

export async function getAllCoreMemory(): Promise<CoreMemoryEntry[]> {
  const db = getSupabase();
  if (!db) return [];

  const { data, error } = await db
    .from("core_memory")
    .select("*")
    .order("key");

  if (error) {
    console.error("❌ Failed to fetch core memory:", error.message);
    return [];
  }

  return data as CoreMemoryEntry[];
}
