import { Bot } from "grammy";
import { config } from "./config.js";
import { runAgent } from "./agent.js";
import { transcribeVoice, synthesizeSpeech, parseVoiceIntent } from "./voice.js";
import { InputFile } from "grammy";
import { storeMessage, getMemoryContextString, triggerFactExtraction, getSessionId } from "./memory/index.js";

// ── Telegram Bot ──────────────────────────────────────────────────────
// grammY with long-polling. No web server, no exposed ports.
// Auth middleware silently ignores non-whitelisted users.

export const bot = new Bot(config.telegramToken);

// ── Auth guard ──
bot.use(async (ctx, next) => {
  const userId = ctx.from?.id;
  if (!userId || !config.allowedUserIds.includes(userId)) {
    return; // silently ignore
  }
  await next();
});

// ── /start command ──
bot.command("start", async (ctx) => {
  await ctx.reply(
    "🦀 **Gravity Claw is online.**\n\n" +
      "I'm your personal AI assistant. I use Claude for complex tasks and a fast model for quick questions.\n\n" +
      "Try asking:\n" +
      "• _What time is it?_\n" +
      "• _Help me build a React component_\n" +
      "• _Tell me a joke_",
    { parse_mode: "Markdown" }
  );
});

// ── /setup command ──
bot.command("setup", async (ctx) => {
  // We handle this by sending a prompt to the agent just like a normal message,
  // but explicitly telling it to start the setup flow.
  const userMessage = "/setup (Please start the core memory interview now)";
  const userName = ctx.from?.first_name || "User";
  const chatId = ctx.chat.id;

  console.log(`\n💬 [${userName}] /setup`);

  try {
    let memoryContext = "";
    try {
      await storeMessage("user", "/setup", chatId);
      memoryContext = await getMemoryContextString("/setup", chatId);
    } catch (memErr) {
      console.error("  ⚠️ Memory retrieval failed, continuing without:", memErr);
    }

    const { reply, route, agentId } = await runAgent(userMessage, () => {
      ctx.replyWithChatAction("typing").catch(() => {});
    }, { memoryContext, userId: ctx.from?.id, sessionId: getSessionId(chatId) });

    console.log(`  🧭 Routed to ${route.provider} [${route.tier}]${agentId ? ` (agent: ${agentId})` : ""}`);

    await sendReply(ctx, reply);
    console.log(`  📤 Replied`);

    try {
      const episodeId = await storeMessage("assistant", reply, chatId);
      triggerFactExtraction(chatId, episodeId ?? undefined);
    } catch (memErr) {
      console.error("  ⚠️ Memory storage failed:", memErr);
    }
  } catch (err) {
    console.error("  ❌ Error:", err);
    await ctx.reply("Sorry, something went wrong starting setup. Check the console for details.");
  }
});

// ── /heartbeat command (Manual Trigger) ──
bot.command("heartbeat", async (ctx) => {
  const chatId = ctx.chat.id;
  console.log(`\n💬 [${ctx.from?.first_name || "User"}] /heartbeat`);
  await ctx.reply("💓 Triggering manual accountability heartbeat...");
  
  // Dynamic import to avoid circular dependency (heartbeat.ts imports bot)
  import("./heartbeat.js").then((hb) => {
    hb.triggerHeartbeat(chatId, "accountability");
  }).catch(err => {
    console.error("Failed to load heartbeat module:", err);
    ctx.reply("❌ Failed to trigger heartbeat.");
  });
});

// ── Handle voice messages ──
bot.on("message:voice", async (ctx) => {
  const userName = ctx.from.first_name || "User";
  const chatId = ctx.chat.id;
  const duration = ctx.message.voice.duration;
  let transcribedText: string | null = null;

  console.log(`\n🎤 [${userName}] Voice note (${duration}s)`);

  try {
    // Send typing indicator
    await ctx.replyWithChatAction("typing").catch(() => {});

    // Download the voice file from Telegram
    const file = await ctx.getFile();
    if (!file.file_path) {
      await ctx.reply("Sorry, I couldn't download your voice note. Try again.");
      return;
    }
    const fileUrl = `https://api.telegram.org/file/bot${config.telegramToken}/${file.file_path}`;
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new Error(`Telegram file download failed: ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());

    console.log(`  🎤 [Voice] Transcribing ${duration}s voice note...`);

    // Transcribe
    const transcription = await transcribeVoice(buffer);
    transcribedText = transcription.text;

    if (!transcribedText.trim()) {
      await ctx.reply("I couldn't make out what you said. Could you try again?");
      return;
    }

    console.log(`  🎤 [Voice] Transcription: "${transcribedText.slice(0, 50)}${transcribedText.length > 50 ? "..." : ""}" (${transcription.language}, ${transcription.duration}s)`);

    // Store transcription + retrieve memory context
    let memoryContext = "";
    try {
      await storeMessage("user", transcribedText, chatId);
      memoryContext = await getMemoryContextString(transcribedText, chatId);
    } catch (memErr) {
      console.error("  ⚠️ Memory retrieval failed, continuing without:", memErr);
    }

    // Run through existing agent pipeline
    const { reply, route, agentId } = await runAgent(transcribedText, () => {
      ctx.replyWithChatAction("typing").catch(() => {});
    }, { source: "voice", memoryContext, userId: ctx.from?.id, sessionId: getSessionId(chatId) });

    console.log(`  🧭 Routed to ${route.provider} [${route.tier}]${agentId ? ` (agent: ${agentId})` : ""}`);

    const { wantsVoice } = parseVoiceIntent(reply);

    if (wantsVoice) {
      // Voice reply — send transcription as text, then voice note
      await ctx.reply(`📝 *You said:* "${transcribedText}"`, { parse_mode: "Markdown" }).catch(async () => {
        await ctx.reply(`📝 You said: "${transcribedText}"`);
      });
      await sendReply(ctx, reply);
    } else {
      // Text reply — include transcription header
      const fullReply = `📝 *You said:* "${transcribedText}"\n\n${reply}`;
      await sendReply(ctx, fullReply);
    }

    console.log(`  📤 Replied`);

    // Store assistant reply + extract facts in background
    try {
      const episodeId = await storeMessage("assistant", reply, chatId);
      triggerFactExtraction(chatId, episodeId ?? undefined);
    } catch (memErr) {
      console.error("  ⚠️ Memory storage failed:", memErr);
    }
  } catch (err) {
    console.error("  ❌ Voice error:", err);

    const errMsg = err instanceof Error ? err.message : String(err);

    // If transcription succeeded but agent failed, show transcription + error
    if (transcribedText) {
      const errorReply = `📝 *You said:* "${transcribedText}"\n\nSorry, I understood you but couldn't generate a response. Try sending it as text.`;
      await ctx.reply(errorReply, { parse_mode: "Markdown" }).catch(async () => {
        await ctx.reply(errorReply);
      });
    } else if (errMsg.includes("rate") || errMsg.includes("429") || errMsg.includes("limit")) {
      await ctx.reply("Sorry, I couldn't process your voice note right now. Try again or send a text message.");
    } else {
      await ctx.reply("Sorry, something went wrong processing your voice note. Try again or send a text message.");
    }
  }
});

// ── Handle all text messages ──
bot.on("message:text", async (ctx) => {
  const userMessage = ctx.message.text;
  const userName = ctx.from.first_name || "User";
  const chatId = ctx.chat.id;

  console.log(`\n💬 [${userName}] ${userMessage}`);

  try {
    // Store user message + retrieve memory context (non-blocking on failure)
    let memoryContext = "";
    try {
      await storeMessage("user", userMessage, chatId);
      memoryContext = await getMemoryContextString(userMessage, chatId);
    } catch (memErr) {
      console.error("  ⚠️ Memory retrieval failed, continuing without:", memErr);
    }

    const { reply, route, agentId } = await runAgent(userMessage, () => {
      ctx.replyWithChatAction("typing").catch(() => {});
    }, { memoryContext, userId: ctx.from.id, sessionId: getSessionId(chatId) });

    console.log(`  🧭 Routed to ${route.provider} [${route.tier}]${agentId ? ` (agent: ${agentId})` : ""}`);

    await sendReply(ctx, reply);
    console.log(`  📤 Replied`);

    // Store assistant reply + extract facts in background
    try {
      const episodeId = await storeMessage("assistant", reply, chatId);
      triggerFactExtraction(chatId, episodeId ?? undefined);
    } catch (memErr) {
      console.error("  ⚠️ Memory storage failed:", memErr);
    }
  } catch (err) {
    console.error("  ❌ Error:", err);
    const errMsg = err instanceof Error ? err.message : String(err);
    let userHint = "Sorry, something went wrong.";
    if (errMsg.includes("rate") || errMsg.includes("429") || errMsg.includes("quota")) {
      userHint = "Sorry, I'm being rate-limited right now. Try again in a minute.";
    } else if (errMsg.includes("timeout") || errMsg.includes("ETIMEDOUT") || errMsg.includes("ECONNREFUSED")) {
      userHint = "Sorry, I couldn't reach my AI provider. Try again shortly.";
    } else if (errMsg.includes("401") || errMsg.includes("403") || errMsg.includes("auth")) {
      userHint = "Sorry, there's an authentication issue with my AI provider. Let <YourName> know.";
    }
    await ctx.reply(userHint);
  }
});

// ── Send reply (with optional voice synthesis) ──
async function sendReply(ctx: any, text: string): Promise<void> {
  const { wantsVoice, cleanText } = parseVoiceIntent(text);

  if (wantsVoice) {
    try {
      console.log(`  🔊 Synthesizing voice reply (${cleanText.length} chars)...`);
      await ctx.replyWithChatAction("record_voice").catch(() => {});
      const audioBuffer = await synthesizeSpeech(cleanText);
      await ctx.replyWithVoice(new InputFile(audioBuffer, "reply.mp3"));
      console.log(`  🔊 Voice reply sent`);
      return;
    } catch (err) {
      console.error(`  ⚠️ TTS failed, falling back to text:`, err);
      // Fall through to text reply
    }
  }

  // Text reply (fallback or default)
  if (cleanText.length <= 4096) {
    await ctx.reply(cleanText, { parse_mode: "Markdown" }).catch(async () => {
      await ctx.reply(cleanText);
    });
  } else {
    const chunks = splitMessage(cleanText, 4096);
    for (const chunk of chunks) {
      await ctx.reply(chunk, { parse_mode: "Markdown" }).catch(async () => {
        await ctx.reply(chunk);
      });
    }
  }
}

// ── Error handler ──
bot.catch((err) => {
  console.error("❌ Bot error:", err.message);
});

// ── Helpers ──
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
