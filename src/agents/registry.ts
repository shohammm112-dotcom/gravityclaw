import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import type { RouteTier } from "../router.js";

// ── Agent Registry ─────────────────────────────────────────────────────
// Loads agent definitions from the agents/ directory at startup.
// Each agent has a soul (personality), optional missions, and a default tier.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AGENTS_DIR = path.join(__dirname, "..", "..", "agents");

export type AgentId = "coordinator" | "dev" | "personal" | "research";

export type AgentDefinition = {
  id: AgentId;
  soul: string;
  missions: string;
  defaultTier: RouteTier;
};

/** Default tier mapping per agent */
const DEFAULT_TIERS: Record<AgentId, RouteTier> = {
  coordinator: "simple",
  dev: "complex",
  personal: "complex",   // switched from "medium" — OpenRouter has no credits
  research: "complex",
};

/** All known agent IDs */
const ALL_AGENT_IDS: AgentId[] = ["coordinator", "dev", "personal", "research"];

/** Loaded agent definitions (populated at startup) */
const agents = new Map<AgentId, AgentDefinition>();

function readFileOrEmpty(filePath: string): string {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return "";
  }
}

/** Load all agent definitions from disk. Call once at startup. */
export function loadAgents(): void {
  const activeAgents = config.activeAgents;

  for (const id of ALL_AGENT_IDS) {
    // Coordinator is always loaded regardless of ACTIVE_AGENTS
    if (id !== "coordinator" && !activeAgents.includes("all") && !activeAgents.includes(id)) {
      console.log(`  ⏭️ Agent "${id}" skipped (not in ACTIVE_AGENTS)`);
      continue;
    }

    const agentDir = path.join(AGENTS_DIR, id);
    const soul = readFileOrEmpty(path.join(agentDir, "soul.md"));
    const missions = readFileOrEmpty(path.join(agentDir, "missions.md"));

    if (!soul) {
      console.warn(`  ⚠️ Agent "${id}" has no soul.md — skipping`);
      continue;
    }

    agents.set(id, {
      id,
      soul,
      missions,
      defaultTier: DEFAULT_TIERS[id],
    });

    console.log(`  ✅ Agent "${id}" loaded (tier: ${DEFAULT_TIERS[id]})`);
  }
}

/** Get a specific agent definition. */
export function getAgent(id: AgentId): AgentDefinition | undefined {
  return agents.get(id);
}

/** Get all loaded specialist agent IDs (excludes coordinator). */
export function getSpecialistIds(): AgentId[] {
  return [...agents.keys()].filter((id) => id !== "coordinator");
}

/** Check if an agent is loaded and available. */
export function isAgentActive(id: AgentId): boolean {
  return agents.has(id);
}
