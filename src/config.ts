import "dotenv/config";

// ── Config ────────────────────────────────────────────────────────────
// All secrets come from .env — never hardcoded.

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    console.error(`❌ Missing required environment variable: ${key}`);
    console.error(`   Copy .env.example → .env and fill in the values.`);
    process.exit(1);
  }
  return value;
}

export const config = {
  /** Telegram bot token from @BotFather */
  telegramToken: requireEnv("TELEGRAM_BOT_TOKEN"),

  /** Anthropic API key — used for complex tasks */
  anthropicApiKey: requireEnv("ANTHROPIC_API_KEY"),

  /** OpenRouter API key — used for simple tasks */
  openrouterApiKey: requireEnv("OPENROUTER_API_KEY"),

  /** Groq API key — used for voice transcription (Whisper) */
  groqApiKey: requireEnv("GROQ_API_KEY"),

  /** Telegram user IDs allowed to interact with this bot */
  allowedUserIds: requireEnv("ALLOWED_USER_IDS")
    .split(",")
    .map((id) => parseInt(id.trim(), 10))
    .filter((id) => !isNaN(id)),

  /** Claude model for complex tasks (via Anthropic direct) */
  complexModel: process.env.COMPLEX_MODEL || "claude-sonnet-4-5-20250929",

  /** Model for simple tasks (via OpenRouter) */
  simpleModel: process.env.SIMPLE_MODEL || "z-ai/glm-4.5-air:free",

  /** Whisper model for voice transcription (via Groq) */
  whisperModel: process.env.WHISPER_MODEL || "whisper-large-v3",

  /** Max agentic loop iterations per message (safety limit) */
  maxIterations: parseInt(process.env.MAX_ITERATIONS || "10", 10),
} as const;

// Validate at least one user ID
if (config.allowedUserIds.length === 0) {
  console.error("❌ ALLOWED_USER_IDS must contain at least one valid user ID");
  process.exit(1);
}

console.log(`✅ Config loaded — ${config.allowedUserIds.length} allowed user(s)`);
