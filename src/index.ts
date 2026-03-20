import { config } from "./config.js";
import { bot } from "./bot.js";

// ── Entrypoint ────────────────────────────────────────────────────────
// Starts the bot with long-polling. No web server, no exposed ports.

async function main() {
  console.log("───────────────────────────────────────");
  console.log("  🦀 Gravity Claw v1.0");
  console.log("  📡 Mode: Telegram long-polling");
  console.log(`  🧠 Complex model: ${config.complexModel}`);
  console.log(`  ⚡ Simple model:  ${config.simpleModel}`);
  console.log(`  🔒 Allowed users: ${config.allowedUserIds.join(", ")}`);
  console.log(`  🔄 Max iterations: ${config.maxIterations}`);
  console.log("───────────────────────────────────────");

  const shutdown = () => {
    console.log("\n👋 Shutting down Gravity Claw...");
    bot.stop();
    process.exit(0);
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  console.log("🚀 Gravity Claw is online! Waiting for messages...\n");
  bot.start();
}

main().catch((err) => {
  console.error("💀 Fatal error:", err);
  process.exit(1);
});
