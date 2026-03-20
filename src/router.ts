// ── Message Router ────────────────────────────────────────────────────
// Decides whether a message needs Claude (complex) or OpenRouter (simple).

export type RouteDecision = {
  provider: "anthropic" | "openrouter";
  reason: string;
};

/** Keywords/patterns that signal a complex task */
const COMPLEX_SIGNALS = [
  // Code & development
  /\b(code|coding|program|script|function|class|component|api|debug|refactor)\b/i,
  /\b(build|create|develop|implement|architect|design|deploy)\b/i,
  /\b(react|vue|angular|next|node|python|typescript|javascript|html|css)\b/i,
  /\b(database|sql|schema|migration|query)\b/i,
  /\b(docker|kubernetes|aws|gcp|azure|vercel|supabase)\b/i,
  // Complex reasoning
  /\b(analyze|compare|evaluate|optimize|plan|strategy|architecture)\b/i,
  /\b(explain.*(?:how|why|detail)|deep\s*dive|break.*down)\b/i,
  // Project work
  /\b(project|repository|repo|codebase|module|package)\b/i,
  /\b(test|testing|unit test|integration|ci\/cd)\b/i,
  /\b(bug|error|fix|issue|problem.*with.*code)\b/i,
];

/** Minimum message length that hints at complexity */
const COMPLEX_LENGTH_THRESHOLD = 300;

export function routeMessage(message: string): RouteDecision {
  // Check for complexity signals
  for (const pattern of COMPLEX_SIGNALS) {
    if (pattern.test(message)) {
      return {
        provider: "anthropic",
        reason: `matched complexity pattern: ${pattern.source.slice(0, 30)}`,
      };
    }
  }

  // Very long messages likely need deeper reasoning
  if (message.length > COMPLEX_LENGTH_THRESHOLD) {
    return {
      provider: "anthropic",
      reason: `message length ${message.length} > ${COMPLEX_LENGTH_THRESHOLD}`,
    };
  }

  // Default: simple task → OpenRouter
  return {
    provider: "openrouter",
    reason: "no complexity signals detected",
  };
}
