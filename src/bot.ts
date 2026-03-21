import { Bot } from "grammy";
import { config } from "./config.js";
import { runAgent } from "./agent.js";
import { transcribeVoice } from "./voice.js";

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

// ── Handle voice messages ──
bot.on("message:voice", async (ctx) => {
  const userName = ctx.from.first_name || "User";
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

    // Run through existing agent pipeline
    const { reply, route } = await runAgent(transcribedText, () => {
      ctx.replyWithChatAction("typing").catch(() => {});
    }, { source: "voice" });

    const routeEmoji = route.provider === "anthropic" ? "🧠" : "⚡";
    console.log(`  ${routeEmoji} Routed to ${route.provider}`);

    // Format response with transcription header
    const fullReply = `📝 *You said:* "${transcribedText}"\n\n${reply}`;

    // Telegram 4096 char limit
    if (fullReply.length <= 4096) {
      await ctx.reply(fullReply, { parse_mode: "Markdown" }).catch(async () => {
        await ctx.reply(fullReply);
      });
    } else {
      const chunks = splitMessage(fullReply, 4096);
      for (const chunk of chunks) {
        await ctx.reply(chunk, { parse_mode: "Markdown" }).catch(async () => {
          await ctx.reply(chunk);
        });
      }
    }

    console.log(`  📤 Replied (${fullReply.length} chars)`);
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

  console.log(`\n💬 [${userName}] ${userMessage}`);

  try {
    const { reply, route } = await runAgent(userMessage, () => {
      ctx.replyWithChatAction("typing").catch(() => {});
    });

    // Add a subtle route indicator
    const routeEmoji = route.provider === "anthropic" ? "🧠" : "⚡";
    console.log(`  ${routeEmoji} Routed to ${route.provider}`);

    // Telegram 4096 char limit
    if (reply.length <= 4096) {
      await ctx.reply(reply, { parse_mode: "Markdown" }).catch(async () => {
        await ctx.reply(reply); // fallback without markdown
      });
    } else {
      const chunks = splitMessage(reply, 4096);
      for (const chunk of chunks) {
        await ctx.reply(chunk, { parse_mode: "Markdown" }).catch(async () => {
          await ctx.reply(chunk);
        });
      }
    }

    console.log(`  📤 Replied (${reply.length} chars)`);
  } catch (err) {
    console.error("  ❌ Error:", err);
    await ctx.reply("Sorry, something went wrong. Check the console for details.");
  }
});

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
