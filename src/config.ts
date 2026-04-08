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

  /** Google AI Studio API key — used for complex tasks (Gemini) */
  geminiApiKey: requireEnv("GEMINI_API_KEY"),

  /** Groq API key — used for voice transcription (Whisper) */
  groqApiKey: requireEnv("GROQ_API_KEY"),

  /** ElevenLabs API key — used for text-to-speech voice messages */
  elevenLabsApiKey: process.env.ELEVENLABS_API_KEY || "",

  /** Telegram user IDs allowed to interact with this bot */
  allowedUserIds: requireEnv("ALLOWED_USER_IDS")
    .split(",")
    .map((id) => parseInt(id.trim(), 10))
    .filter((id) => !isNaN(id)),

  /** Gemini model for complex tasks (via Google AI Studio) */
  complexModel: process.env.COMPLEX_MODEL || "gemini-2.5-flash",

  /** Model for medium tasks (capable but cheaper than Gemini Pro) */
  mediumModel: process.env.MEDIUM_MODEL || "gemini-2.5-flash",

  /** Model for simple tasks */
  simpleModel: process.env.SIMPLE_MODEL || "gemini-2.5-flash",

  /** Whisper model for voice transcription (via Groq) */
  whisperModel: process.env.WHISPER_MODEL || "whisper-large-v3",

  /** Max agentic loop iterations per message (safety limit) */
  maxIterations: parseInt(process.env.MAX_ITERATIONS || "10", 10),

  // ── Memory System (optional — bot works without these) ──

  /** Supabase project URL */
  supabaseUrl: process.env.SUPABASE_URL || "",

  /** Supabase service role key (server-side, bypasses RLS) */
  supabaseKey: process.env.SUPABASE_SERVICE_KEY || "",

  /** Gemini embedding model for semantic search */
  embeddingModel: process.env.EMBEDDING_MODEL || "text-embedding-004",

  // ── Multi-Agent (optional — all agents enabled by default) ──

  /** Active agents: comma-separated agent IDs (dev, personal, research) or "all" */
  activeAgents: (process.env.ACTIVE_AGENTS || "all").split(",").map(s => s.trim()),

  // ── Cron Jobs (optional — all enabled by default) ──

  /** Enable/disable individual cron jobs via comma-separated list, or "all" */
  enabledCrons: (process.env.ENABLED_CRONS || "all").split(",").map(s => s.trim()),

  // ── Dashboard (optional) ──

  /** Port for the web dashboard API server */
  dashboardPort: parseInt(process.env.DASHBOARD_PORT || "3000", 10),
} as const;

// Validate at least one user ID
if (config.allowedUserIds.length === 0) {
  console.error("❌ ALLOWED_USER_IDS must contain at least one valid user ID");
  process.exit(1);
}

const memoryStatus = config.supabaseUrl ? "memory enabled" : "memory disabled";
console.log(`✅ Config loaded — ${config.allowedUserIds.length} allowed user(s), ${memoryStatus}`);
