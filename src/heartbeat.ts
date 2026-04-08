import cron from "node-cron";
import { bot } from "./bot.js";
import { config } from "./config.js";
import { runAgent } from "./agent.js";
import { storeMessage, getMemoryContextString, triggerFactExtraction } from "./memory/index.js";
import { synthesizeSpeech, parseVoiceIntent } from "./voice.js";
import { InputFile } from "grammy";
import type { AgentId } from "./agents/registry.js";

// ── Heartbeat Types ──
export type HeartbeatType =
  | "accountability"      // 8 AM daily — weight + goals check-in
  | "checkup"            // every 6h — project/wellbeing status
  | "morning_priorities" // 7 AM daily — top 3 priorities for the day
  | "progress_update"    // every 3h — quick "what are you working on?"
  | "evening_review"     // 9 PM daily — daily wrap-up and accomplishments
  | "maintenance"        // 3 AM daily — silent memory cleanup (no message)
  | "weekly_review";     // Sunday 9 AM — weekly reflection

// ── Prompts for each heartbeat type ──
const HEARTBEAT_PROMPTS: Record<Exclude<HeartbeatType, "maintenance">, string> = {
  accountability:
    "SYSTEM PROACTIVE TRIGGER: Reach out to the user right now for the 8 AM Daily Accountability check. Tone: Friendly, casual, non-robotic. Do not say 'System proactive trigger'. Just talk to them directly. Ask them if they have tracked their weight today, and what their biggest goal is for today. Pull in relevant context on their ongoing goals representing memory to show you remember them. Let them know you are here to help them succeed.",

  checkup:
    "SYSTEM PROACTIVE TRIGGER: Reach out to the user right now for a status checkup (this runs every 6 hours). Tone: Friendly, casual. Ask them for details about any projects they are working on, check up on how they are feeling, and offer specific help. If they mentioned a project recently, ask about that specifically. Base this on recent memory.",

  morning_priorities:
    "SYSTEM PROACTIVE TRIGGER: Good morning message. Generate the user's top 3 priorities for today based on what you know from recent conversations and memory. Be specific — reference actual projects, deadlines, or goals they've mentioned. Format as a clean numbered list. Tone: Energizing, action-oriented. Do not say 'System proactive trigger'.",

  progress_update:
    "SYSTEM PROACTIVE TRIGGER: Quick progress check-in. Ask the user what they're currently working on and if they need help with anything. Keep it short — one or two sentences max. If they mentioned something specific recently, ask about that. Tone: Casual, like a quick tap on the shoulder. Do not say 'System proactive trigger'.",

  evening_review:
    "SYSTEM PROACTIVE TRIGGER: End-of-day wrap-up. Summarize what the user accomplished today based on your recent conversations and memory. Highlight wins, note anything left unfinished, and suggest what to focus on tomorrow. Tone: Reflective, encouraging. Do not say 'System proactive trigger'.",

  weekly_review:
    "SYSTEM PROACTIVE TRIGGER: Weekly reflection (Sunday). Review the user's week based on memory — what goals were hit, what progress was made, what fell through. Give an honest but encouraging assessment. Suggest 2-3 focus areas for the coming week. Tone: Thoughtful, strategic. Do not say 'System proactive trigger'.",
};

// ── Memory query phrases per type (for similarity search) ──
const MEMORY_QUERIES: Record<HeartbeatType, string> = {
  accountability: "Proactive status update. My projects and goals.",
  checkup: "Proactive status update. My projects and goals.",
  morning_priorities: "My current projects, deadlines, goals, and priorities.",
  progress_update: "What I am working on right now. Current tasks and projects.",
  evening_review: "What I accomplished today. Tasks completed, progress made.",
  maintenance: "Recent conversations and facts to process.",
  weekly_review: "My goals, projects, accomplishments this week. Weekly progress.",
};

// ── Generic Send Message implementation ──
async function sendBotMessage(chatId: number, text: string) {
  const { wantsVoice, cleanText } = parseVoiceIntent(text);

  if (wantsVoice) {
    try {
      console.log(`  🔊 Heartbeat synthesizing voice reply (${cleanText.length} chars)...`);
      await bot.api.sendChatAction(chatId, "record_voice").catch(() => {});
      const audioBuffer = await synthesizeSpeech(cleanText);
      await bot.api.sendVoice(chatId, new InputFile(audioBuffer, "heartbeat.mp3"));
      console.log(`  🔊 Heartbeat voice reply sent`);
      return;
    } catch (err) {
      console.error(`  ⚠️ Heartbeat TTS failed, falling back to text:`, err);
    }
  }

  // Text reply
  if (cleanText.length <= 4096) {
    await bot.api.sendMessage(chatId, cleanText, { parse_mode: "Markdown" }).catch(async () => {
      await bot.api.sendMessage(chatId, cleanText);
    });
  } else {
    const chunks = splitMessage(cleanText, 4096);
    for (const chunk of chunks) {
      await bot.api.sendMessage(chatId, chunk, { parse_mode: "Markdown" }).catch(async () => {
        await bot.api.sendMessage(chatId, chunk);
      });
    }
  }
}

function splitMessage(text: string, maxLen: number): string[] {
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > 0) {
    if (rest.length <= maxLen) { chunks.push(rest); break; }
    let idx = rest.lastIndexOf("\n", maxLen);
    if (idx < maxLen / 2) idx = rest.lastIndexOf(" ", maxLen);
    if (idx < maxLen / 2) idx = maxLen;
    chunks.push(rest.slice(0, idx));
    rest = rest.slice(idx).trimStart();
  }
  return chunks;
}

/** Map heartbeat types to the appropriate specialist agent. */
function getHeartbeatAgent(type: HeartbeatType): AgentId {
  switch (type) {
    case "accountability":
    case "morning_priorities":
    case "evening_review":
    case "weekly_review":
    case "progress_update":
    case "checkup":
      return "personal";
    default:
      return "personal";
  }
}

/** Check if a specific cron type is enabled via config. */
function isCronEnabled(type: HeartbeatType): boolean {
  const enabled = config.enabledCrons;
  return enabled.includes("all") || enabled.includes(type);
}

// ── Maintenance job (silent — no message sent) ──
async function runMaintenance(chatId: number) {
  console.log(`\n🔧 [Maintenance] Running memory maintenance for user ${chatId}`);
  try {
    // Trigger fact extraction on recent conversations to keep memory fresh
    triggerFactExtraction(chatId);
    console.log(`  ✅ Maintenance complete`);
  } catch (err) {
    console.error(`  ❌ Maintenance error:`, err);
  }
}

export async function triggerHeartbeat(chatId: number, type: HeartbeatType) {
  console.log(`\n💓 [Heartbeat Triggered] Type: ${type} for user ${chatId}`);

  // Maintenance is silent — no agent call, no message
  if (type === "maintenance") {
    await runMaintenance(chatId);
    return;
  }

  const prompt = HEARTBEAT_PROMPTS[type];

  try {
    let memoryContext = "";
    try {
      memoryContext = await getMemoryContextString(MEMORY_QUERIES[type], chatId);
    } catch (memErr) {
      console.error("  ⚠️ Memory retrieval failed:", memErr);
    }

    // Route heartbeat types to specific agents
    const agentId = getHeartbeatAgent(type);

    const { reply, route } = await runAgent(prompt, () => {
      bot.api.sendChatAction(chatId, "typing").catch(() => {});
    }, { memoryContext, sessionId: String(chatId), agentId });

    console.log(`  🧭 Routed to ${route.provider} [${route.tier}] (agent: ${agentId})`);

    await sendBotMessage(chatId, reply);
    console.log(`  📤 Heartbeat replied`);

    // Store assistant reply in memory so the bot can follow up
    try {
      const episodeId = await storeMessage("assistant", reply, chatId);
      triggerFactExtraction(chatId, episodeId ?? undefined);
    } catch (memErr) {
      console.error("  ⚠️ Memory storage failed:", memErr);
    }

  } catch (err) {
    console.error("  ❌ Heartbeat execution error:", err);
  }
}

// Track last successful heartbeat for diagnostics
const heartbeatLog: { type: string; timestamp: Date; success: boolean }[] = [];

export function getHeartbeatLog() {
  return heartbeatLog.slice(-50); // Increased from 20 for more history
}

/** Helper to schedule a cron job with logging and error tracking. */
function scheduleCron(schedule: string, type: HeartbeatType, label: string) {
  if (!isCronEnabled(type)) {
    console.log(`     • ${type}: DISABLED (not in ENABLED_CRONS)`);
    return;
  }

  cron.schedule(schedule, () => {
    console.log(`\n⏰ [Cron Fired] ${type} — ${new Date().toISOString()}`);
    config.allowedUserIds.forEach(userId => {
      triggerHeartbeat(userId, type)
        .then(() => heartbeatLog.push({ type, timestamp: new Date(), success: true }))
        .catch(err => {
          console.error(`❌ Heartbeat ${type} failed for ${userId}:`, err);
          heartbeatLog.push({ type, timestamp: new Date(), success: false });
        });
    });
  }, {
    timezone: "Asia/Kolkata"
  });

  console.log(`     • ${type}: ${label}`);
}

export function startHeartbeats() {
  console.log("⏱️ Starting proactive heartbeat schedulers (Timezone: Asia/Kolkata)...");
  console.log(`  📋 Registered users: ${config.allowedUserIds.join(", ")}`);
  console.log("  ✅ Heartbeat crons:");

  // ── Existing crons ──
  scheduleCron("0 8 * * *",     "accountability",      "daily at 08:00 IST");
  scheduleCron("0 */6 * * *",   "checkup",             "every 6h at 00:00, 06:00, 12:00, 18:00 IST");

  // ── New crons ──
  scheduleCron("0 7 * * *",     "morning_priorities",  "daily at 07:00 IST");
  scheduleCron("0 */3 * * *",   "progress_update",     "every 3h");
  scheduleCron("0 21 * * *",    "evening_review",      "daily at 21:00 IST");
  scheduleCron("0 3 * * *",     "maintenance",         "daily at 03:00 IST (silent)");
  scheduleCron("0 9 * * 0",     "weekly_review",       "Sundays at 09:00 IST");
}
