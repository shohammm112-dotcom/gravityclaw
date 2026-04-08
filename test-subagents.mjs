// test-subagents.mjs — run with: node test-subagents.mjs
import { spawnSync } from "node:child_process";

function isToolInstalled(cmd) {
  const result = spawnSync("bash", ["-i", "-c", `which ${cmd}`], {
    encoding: "utf8",
    shell: false,
  });
  return { found: result.status === 0, path: result.stdout.trim() };
}

console.log("═══════════════════════════════════════════");
console.log("  Gravity Claw CLI Subagent Diagnostic Test");
console.log("═══════════════════════════════════════════\n");

// ── 1. Check opencode ──────────────────────────────────────────────────────
const opencode = isToolInstalled("opencode");
if (opencode.found) {
  const ver = spawnSync("bash", ["-i", "-c", "opencode --version"], {
    encoding: "utf8",
    shell: false,
  });
  console.log(`✅ opencode: FOUND at ${opencode.path}`);
  console.log(`   Version : ${ver.stdout.trim() || ver.stderr.trim()}`);
} else {
  console.log("❌ opencode: NOT FOUND");
  console.log("   Fix: curl -fsSL https://opencode.ai/install | bash");
}

// ── 2. Check kilo ──────────────────────────────────────────────────────────
const kilo = isToolInstalled("kilo");
if (kilo.found) {
  const ver = spawnSync("bash", ["-i", "-c", "kilo --version"], {
    encoding: "utf8",
    shell: false,
    timeout: 5000,
  });
  console.log(`\n✅ kilo (kilocode): FOUND at ${kilo.path}`);
  console.log(`   Version : ${ver.stdout.trim() || ver.stderr.trim() || "(timed out - needs TTY)"}`);
} else {
  console.log("\n❌ kilo: NOT FOUND");
  console.log("   Fix: sudo npm install -g @kilocode/cli");
}

// ── 3. Summary ────────────────────────────────────────────────────────────
console.log("\n═══════════════════════════════════════════");
const opencodeOk = opencode.found;
const kiloOk = kilo.found;

if (opencodeOk && kiloOk) {
  console.log("🚀 All subagents ready! Gravity Claw will auto-select opencode.");
} else if (opencodeOk || kiloOk) {
  console.log(`⚠️  Partial setup. Active: ${opencodeOk ? "opencode" : "kilo"}`);
} else {
  console.log("🔴 No subagents found. Install at least one.");
}
console.log("═══════════════════════════════════════════\n");
