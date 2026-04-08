// ── Message Router ────────────────────────────────────────────────────
// 4-tier routing: critical → complex → medium → simple
// Each tier maps to a provider + model combination optimised for cost/quality.

export type RouteTier = "critical" | "complex" | "medium" | "simple";

export type RouteDecision = {
  provider: "gemini" | "openrouter" | "anthropic";
  tier: RouteTier;
  reason: string;
};

// ── Tier signal patterns ─────────────────────────────────────────────

/** Critical: agentic multi-step tasks, deployment, infrastructure */
const CRITICAL_SIGNALS = [
  /\b(deploy|rollback|migration|infrastructure|production|ci\/cd|pipeline)\b/i,
  /\b(docker|kubernetes|k8s|terraform|aws|gcp|azure)\b/i,
  /\b(security|vulnerability|auth|oauth|credentials|encrypt)\b/i,
  /\b(refactor|architect|redesign|overhaul)\b/i,
  /\b(database.*schema|schema.*change|alter\s+table)\b/i,
];

/** Complex: code generation, deep reasoning, multi-file work */
const COMPLEX_SIGNALS = [
  /\b(code|coding|program|script|function|class|component|api|debug)\b/i,
  /\b(build|create|develop|implement|design)\b/i,
  /\b(react|vue|angular|next|node|python|typescript|javascript)\b/i,
  /\b(database|sql|query)\b/i,
  /\b(analyze|compare|evaluate|optimize|plan|strategy)\b/i,
  /\b(explain.*(?:how|why|detail)|deep\s*dive|break.*down)\b/i,
  /\b(project|repository|repo|codebase|module|package)\b/i,
  /\b(test|testing|unit test|integration)\b/i,
  /\b(bug|error|fix|issue|problem.*with.*code)\b/i,
];

/** Medium: summaries, moderate reasoning, structured answers */
const MEDIUM_SIGNALS = [
  /\b(summarize|summary|outline|list|compare)\b/i,
  /\b(draft|write|compose|email|message|letter)\b/i,
  /\b(translate|convert|format|restructure)\b/i,
  /\b(research|find|look\s*up|search)\b/i,
  /\b(schedule|calendar|reminder|todo|task)\b/i,
  /\b(review|feedback|critique|suggest)\b/i,
];

/** Length thresholds per tier */
const CRITICAL_LENGTH_THRESHOLD = 500;
const COMPLEX_LENGTH_THRESHOLD = 300;
const MEDIUM_LENGTH_THRESHOLD = 150;

// ── Provider mapping per tier ────────────────────────────────────────
// critical  → gemini (complexModel)   — best reasoning, tools, agentic loops
// complex   → gemini (complexModel)   — strong coding/analysis
// medium    → openrouter (mediumModel) — capable but cheaper
// simple    → openrouter (simpleModel) — fast, free/near-free

export function routeMessage(message: string): RouteDecision {
  // Tier 1: Critical
  for (const pattern of CRITICAL_SIGNALS) {
    if (pattern.test(message)) {
      return {
        provider: "gemini",
        tier: "critical",
        reason: `matched critical pattern: ${pattern.source.slice(0, 40)}`,
      };
    }
  }

  // Very long messages → critical
  if (message.length > CRITICAL_LENGTH_THRESHOLD) {
    return {
      provider: "gemini",
      tier: "critical",
      reason: `message length ${message.length} > ${CRITICAL_LENGTH_THRESHOLD}`,
    };
  }

  // Tier 2: Complex
  for (const pattern of COMPLEX_SIGNALS) {
    if (pattern.test(message)) {
      return {
        provider: "gemini",
        tier: "complex",
        reason: `matched complex pattern: ${pattern.source.slice(0, 40)}`,
      };
    }
  }

  // Moderately long messages → complex
  if (message.length > COMPLEX_LENGTH_THRESHOLD) {
    return {
      provider: "gemini",
      tier: "complex",
      reason: `message length ${message.length} > ${COMPLEX_LENGTH_THRESHOLD}`,
    };
  }

  // Tier 3: Medium
  for (const pattern of MEDIUM_SIGNALS) {
    if (pattern.test(message)) {
      return {
        provider: "gemini",
        tier: "medium",
        reason: `matched medium pattern: ${pattern.source.slice(0, 40)}`,
      };
    }
  }

  if (message.length > MEDIUM_LENGTH_THRESHOLD) {
    return {
      provider: "gemini",
      tier: "medium",
      reason: `message length ${message.length} > ${MEDIUM_LENGTH_THRESHOLD}`,
    };
  }

  // Tier 4: Simple — fast, cheap
  return {
    provider: "gemini",
    tier: "simple",
    reason: "no complexity signals detected",
  };
}
