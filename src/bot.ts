import { Bot } from "grammy";
import { config } from "./config.js";
import { runAgent } from "./agent.js";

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
