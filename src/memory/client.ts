import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config.js";

// ── Supabase Client ──────────────────────────────────────────────────
// Initialized lazily. Returns null if Supabase is not configured,
// allowing the bot to run without memory (graceful degradation).

let _client: SupabaseClient | null = null;
let _initialized = false;

export function getSupabase(): SupabaseClient | null {
  if (_initialized) return _client;
  _initialized = true;

  if (!config.supabaseUrl || !config.supabaseKey) {
    console.log("⚠️  Supabase not configured — memory system disabled");
    return null;
  }

  _client = createClient(config.supabaseUrl, config.supabaseKey);
  console.log("🧠 Memory system connected to Supabase");
  return _client;
}
