import { config } from "./config.js";
import { bot } from "./bot.js";
import { initMcp } from "./mcp/index.js";
import { startApi } from "./api.js";
import { startHeartbeats } from "./heartbeat.js";
import { loadAgents } from "./agents/registry.js";

// ── Entrypoint ────────────────────────────────────────────────────────
// Starts the Telegram bot + web dashboard API.

async function main() {
  console.log("───────────────────────────────────────");
  console.log("  🦀 Gravity Claw v1.0");
  console.log("  📡 Mode: Telegram long-polling");
  console.log(`  🧠 Complex model: ${config.complexModel} (Gemini)`);
  console.log(`  ⚡ Simple model:  ${config.simpleModel}`);
  console.log(`  🔒 Allowed users: ${config.allowedUserIds.join(", ")}`);
  console.log(`  🔄 Max iterations: ${config.maxIterations}`);
  console.log("───────────────────────────────────────");

  // Load multi-agent definitions
  console.log("🤖 Loading agent definitions...");
  loadAgents();

  await initMcp();

  // Start web dashboard API
  startApi(config.dashboardPort);

  const shutdown = () => {
    console.log("\n👋 Shutting down Gravity Claw...");
    bot.stop();
    process.exit(0);
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  console.log("🚀 Gravity Claw is online! Waiting for messages...\n");
  bot.start();
  
  // Start background schedulers
  startHeartbeats();
}

main().catch((err) => {
  console.error("💀 Fatal error:", err);
  process.exit(1);
});
