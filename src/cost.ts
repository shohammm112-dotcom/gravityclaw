// ── Cost Tracking ────────────────────────────────────────────────────
// Logs token usage and estimated cost per API request to Supabase.
// Fails silently — cost logging should never break the bot.

import { getSupabase } from "./memory/client.js";
import type { RouteTier } from "./router.js";

export type UsageData = {
  provider: string;
  model: string;
  tier: RouteTier;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  durationMs: number;
  sessionId?: string;
  userId?: number;
  agentId?: string;
};

// ── Cost rates (USD per 1M tokens) ──────────────────────────────────
// Updated 2025-03 — adjust as pricing changes.
const COST_PER_MILLION: Record<string, { input: number; output: number }> = {
  // Gemini (Google AI Studio)
  "gemini-2.5-flash":           { input: 0.15, output: 0.60 },
  "gemini-2.5-pro":             { input: 1.25, output: 10.00 },
  "gemini-2.0-flash":           { input: 0.10, output: 0.40 },
  "gemini-2.0-flash-001":       { input: 0.10, output: 0.40 },
  // OpenRouter free models
  "z-ai/glm-4.5-air:free":     { input: 0, output: 0 },
  // OpenRouter paid models (common middle-tier picks)
  "google/gemini-2.0-flash-001": { input: 0.10, output: 0.40 },
  // Anthropic
  "claude-sonnet-4-5-20250929": { input: 3.00, output: 15.00 },
};

function estimateCost(model: string, promptTokens: number, completionTokens: number): number {
  const rates = COST_PER_MILLION[model];
  if (!rates) return 0;
  return (promptTokens * rates.input + completionTokens * rates.output) / 1_000_000;
}

export async function logUsage(usage: UsageData): Promise<void> {
  const cost = estimateCost(usage.model, usage.promptTokens, usage.completionTokens);

  console.log(
    `  💰 [Cost] ${usage.provider}/${usage.model} (${usage.tier}) — ` +
    `${usage.totalTokens} tokens, $${cost.toFixed(6)}, ${usage.durationMs}ms`
  );

  const sb = getSupabase();
  if (!sb) return;

  try {
    const { error } = await sb.from("cost_log").insert({
      provider: usage.provider,
      model: usage.model,
      tier: usage.tier,
      prompt_tokens: usage.promptTokens,
      completion_tokens: usage.completionTokens,
      total_tokens: usage.totalTokens,
      estimated_cost: cost,
      session_id: usage.sessionId || null,
      user_id: usage.userId || null,
      agent_id: usage.agentId || null,
      duration_ms: usage.durationMs,
    });
    if (error) console.warn(`  ⚠️ [Cost] Failed to log: ${error.message}`);
  } catch (err) {
    console.warn(`  ⚠️ [Cost] Insert error: ${err instanceof Error ? err.message : err}`);
  }
}
