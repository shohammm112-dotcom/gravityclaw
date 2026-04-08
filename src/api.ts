import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runAgent, type AgentEvent, type OnAgentEvent } from "./agent.js";
import { getConnectedServersInfo, getMcpConfig } from "./mcp/index.js";
import { storeMessage, getMemoryContextString, triggerFactExtraction, isMemoryEnabled, getAllCoreMemory } from "./memory/index.js";
import { getSupabase } from "./memory/client.js";
import { config } from "./config.js";
import { getAgent, getSpecialistIds, isAgentActive, type AgentId } from "./agents/registry.js";
import { getHeartbeatLog, triggerHeartbeat, type HeartbeatType } from "./heartbeat.js";
import { execute as runSubagent } from "./tools/cli_subagent.js";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Safely serialize any thrown value into a meaningful error string */
function toErrorString(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    // Supabase PostgrestError: { message, code, details, hint }
    const obj = err as Record<string, unknown>;
    if (obj.message) return `${obj.message}${obj.code ? ` (code: ${obj.code})` : ""}${obj.hint ? ` — ${obj.hint}` : ""}`;
    try { return JSON.stringify(err); } catch { /* fall through */ }
  }
  return String(err);
}

// ── Express API ──────────────────────────────────────────────────────
// Runs alongside the Telegram bot in the same process.
// Serves the web dashboard API on localhost.

export const app = express();
app.use(cors());
app.use(express.json());

// Sentinel chat ID for web dashboard sessions
const WEB_CHAT_ID = 0;

// ── GET /api/health ──
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    uptime: process.uptime(),
    memoryEnabled: isMemoryEnabled(),
  });
});

// ── GET /api/mcps ──
app.get("/api/mcps", async (_req, res) => {
  try {
    const servers = getConnectedServersInfo();
    const rawConfig = await getMcpConfig();
    res.json({ servers, config: rawConfig });
  } catch (err) {
    res.status(500).json({ error: toErrorString(err) });
  }
});

// ── GET /api/history ──
app.get("/api/history", async (req, res) => {
  try {
    const db = getSupabase();
    if (!db) return res.json({ episodes: [], message: "Memory not configured" });

    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const offset = parseInt(req.query.offset as string) || 0;

    const { data, error } = await db
      .from("episodes")
      .select("id, session_id, role, content, created_at")
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;
    res.json({ episodes: data || [] });
  } catch (err) {
    res.status(500).json({ error: toErrorString(err) });
  }
});

// ── GET /api/memory/core ──
app.get("/api/memory/core", async (_req, res) => {
  try {
    const entries = await getAllCoreMemory();
    res.json({ entries });
  } catch (err) {
    res.status(500).json({ error: toErrorString(err) });
  }
});

// ── GET /api/memory/facts ──
app.get("/api/memory/facts", async (req, res) => {
  try {
    const db = getSupabase();
    if (!db) return res.json({ facts: [] });

    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const { data, error } = await db
      .from("facts")
      .select("id, content, category, confidence, created_at, updated_at")
      .is("superseded_by", null)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    res.json({ facts: data || [] });
  } catch (err) {
    res.status(500).json({ error: toErrorString(err) });
  }
});

// ── GET /api/settings ──
app.get("/api/settings", (_req, res) => {
  res.json({
    complexModel: config.complexModel,
    simpleModel: config.simpleModel,
    maxIterations: config.maxIterations,
    memoryEnabled: isMemoryEnabled(),
    whisperModel: config.whisperModel,
    providers: {
      gemini: !!config.geminiApiKey,
      anthropic: !!config.anthropicApiKey,
      openrouter: !!config.openrouterApiKey,
      groq: !!config.groqApiKey,
      elevenlabs: !!config.elevenLabsApiKey,
    },
  });
});

// ── POST /api/chat (SSE streaming) ──
app.post("/api/chat", async (req, res) => {
  const { message } = req.body;
  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "message is required" });
  }

  // SSE headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });

  const sendSSE = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    // Store user message + get memory context
    let memoryContext = "";
    try {
      await storeMessage("user", message, WEB_CHAT_ID);
      memoryContext = await getMemoryContextString(message, WEB_CHAT_ID);
    } catch (memErr) {
      console.error("  [Web] Memory error:", memErr);
    }

    const onEvent: OnAgentEvent = (event: AgentEvent) => {
      sendSSE(event.type, event.payload);
    };

    const { reply, route } = await runAgent(message, undefined, {
      source: "web",
      memoryContext,
      onEvent,
      sessionId: String(WEB_CHAT_ID),
    });

    // Store assistant reply
    try {
      const episodeId = await storeMessage("assistant", reply, WEB_CHAT_ID);
      triggerFactExtraction(WEB_CHAT_ID, episodeId ?? undefined);
    } catch (memErr) {
      console.error("  [Web] Memory storage error:", memErr);
    }

    sendSSE("done", { reply, route });
    res.end();
  } catch (err) {
    sendSSE("error", { message: err instanceof Error ? err.message : String(err) });
    res.end();
  }
});

// ── GET /api/agents ──
app.get("/api/agents", (_req, res) => {
  const allIds: AgentId[] = ["coordinator", "dev", "personal", "research"];
  const agents = allIds.map((id) => {
    const def = getAgent(id);
    return {
      id,
      soul: def?.soul.slice(0, 200) ?? "",
      missions: def?.missions.slice(0, 200) ?? "",
      defaultTier: def?.defaultTier ?? "simple",
      active: isAgentActive(id),
    };
  });
  res.json({ agents });
});

// ── GET /api/heartbeats ──
app.get("/api/heartbeats", (_req, res) => {
  const heartbeats = getHeartbeatLog();
  res.json({ heartbeats });
});

// ── GET /api/costs ──
app.get("/api/costs", async (req, res) => {
  try {
    const db = getSupabase();
    if (!db) return res.json({ entries: [], summary: null, message: "Supabase not configured" });

    const days = Math.min(parseInt(req.query.days as string) || 7, 90);
    const agentId = req.query.agent_id as string | undefined;
    const provider = req.query.provider as string | undefined;

    const since = new Date(Date.now() - days * 86400000).toISOString();

    let query = db
      .from("cost_log")
      .select("*")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500);

    if (agentId) query = query.eq("agent_id", agentId);
    if (provider) query = query.eq("provider", provider);

    const { data, error } = await query;
    if (error) throw error;

    const entries = data || [];

    // Build summary
    const summary = {
      totalCost: 0,
      totalTokens: 0,
      requestCount: entries.length,
      byProvider: {} as Record<string, { cost: number; tokens: number; count: number }>,
      byTier: {} as Record<string, { cost: number; tokens: number; count: number }>,
      byAgent: {} as Record<string, { cost: number; tokens: number; count: number }>,
    };

    for (const e of entries) {
      summary.totalCost += e.estimated_cost || 0;
      summary.totalTokens += e.total_tokens || 0;

      for (const [key, field] of [
        [e.provider, summary.byProvider],
        [e.tier, summary.byTier],
        [e.agent_id || "unknown", summary.byAgent],
      ] as [string, Record<string, { cost: number; tokens: number; count: number }>][]) {
        if (!field[key]) field[key] = { cost: 0, tokens: 0, count: 0 };
        field[key].cost += e.estimated_cost || 0;
        field[key].tokens += e.total_tokens || 0;
        field[key].count += 1;
      }
    }

    res.json({ entries, summary });
  } catch (err) {
    res.status(500).json({ error: toErrorString(err) });
  }
});

// ── GET /api/tasks ──
app.get("/api/tasks", async (req, res) => {
  try {
    const db = getSupabase();
    if (!db) return res.json({ tasks: [], message: "Supabase not configured" });

    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const { data, error } = await db
      .from("task_completions")
      .select("id, task_description, proof_type, proof_value, completed_at")
      .order("completed_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    res.json({ tasks: data || [] });
  } catch (err) {
    res.status(500).json({ error: toErrorString(err) });
  }
});

// ── POST /api/heartbeat/trigger ──
app.post("/api/heartbeat/trigger", async (req, res) => {
  const { type, chatId } = req.body;
  const validTypes: HeartbeatType[] = [
    "accountability", "checkup", "morning_priorities",
    "progress_update", "evening_review", "maintenance", "weekly_review",
  ];

  if (!type || !validTypes.includes(type)) {
    return res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(", ")}` });
  }
  if (!chatId || typeof chatId !== "number") {
    return res.status(400).json({ error: "chatId (number) is required" });
  }

  try {
    await triggerHeartbeat(chatId, type as HeartbeatType);
    res.json({ success: true, type, chatId });
  } catch (err) {
    res.status(500).json({ error: toErrorString(err) });
  }
});

// ── GET /api/subagent/status ──
// Returns which CLI subagents are installed and available
app.get("/api/subagent/status", (_req, res) => {
  function checkTool(cmd: string) {
    try {
      const r = spawnSync("bash", ["-i", "-c", `which ${cmd}`], { encoding: "utf8", shell: false });
      return { installed: r.status === 0, path: r.stdout.trim() || null };
    } catch {
      return { installed: false, path: null };
    }
  }

  const opencode = checkTool("opencode");
  const kilo = checkTool("kilo");

  // Check versions
  function getVersion(cmd: string): string | null {
    try {
      const r = spawnSync("bash", ["-i", "-c", `${cmd} --version`], {
        encoding: "utf8", shell: false, timeout: 4000,
      });
      return r.stdout.trim() || r.stderr.trim() || null;
    } catch {
      return null;
    }
  }

  res.json({
    tools: {
      opencode: { ...opencode, version: opencode.installed ? getVersion("opencode") : null },
      kilocode: { ...kilo, version: kilo.installed ? getVersion("kilo") : null },
    },
    activeDefault: opencode.installed ? "opencode" : kilo.installed ? "kilocode" : null,
  });
});

// ── POST /api/subagent ──
// Dispatches a task to a CLI subagent (opencode or kilocode) and streams output via SSE
app.post("/api/subagent", async (req, res) => {
  const { task, preferred_tool = "auto", directory } = req.body;

  if (!task || typeof task !== "string") {
    return res.status(400).json({ error: "task (string) is required" });
  }

  // SSE headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });

  const sendSSE = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendSSE("start", { task, preferred_tool, directory: directory || null });

  try {
    const result = await runSubagent({ task, preferred_tool, directory });
    const parsed = JSON.parse(result);
    sendSSE("done", parsed);
  } catch (err) {
    sendSSE("error", { message: err instanceof Error ? err.message : String(err) });
  }

  res.end();
});

// ── Error middleware ──
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("  [API] Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

export function startApi(port: number): void {
  // Serve the built dashboard (dashboard/dist) for production use
  const dashboardDir = path.join(__dirname, "..", "dashboard", "dist");
  app.use(express.static(dashboardDir));

  // SPA fallback: serve index.html for any non-API route
  app.use((_req, res) => {
    res.sendFile(path.join(dashboardDir, "index.html"));
  });

  app.listen(port, () => {
    console.log(`  🌐 Dashboard running on http://localhost:${port}`);
  });
}
