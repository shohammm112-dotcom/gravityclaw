import { config } from "../src/config.js";
import { triggerHeartbeat } from "../src/heartbeat.js";
import { initMcp } from "../src/mcp/index.js";

async function main() {
  console.log("🚀 Initializing MCP connections for manual trigger...");
  await initMcp();
  
  console.log("💓 Forcing accountability heartbeat for all authorized users...");
  for (const uid of config.allowedUserIds) {
    await triggerHeartbeat(uid, "accountability");
  }
  
  console.log("✅ Manual heartbeat sent. Exiting in 3s...");
  setTimeout(() => process.exit(0), 3000);
}

main().catch(err => {
  console.error("❌ Fatal error in manual trigger:", err);
  process.exit(1);
});
