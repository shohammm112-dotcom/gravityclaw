import type {
  McpServerInfo, McpConfig, Episode, CoreMemoryEntry, Fact, Settings,
  AgentInfo, HeartbeatEntry, CostEntry, CostSummary, TaskCompletion,
} from "./types";

const BASE = "/api";

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json();
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json();
}

export const api = {
  health: () => fetchJson<{ status: string; uptime: number; memoryEnabled: boolean }>("/health"),
  mcps: () => fetchJson<{ servers: McpServerInfo[]; config: McpConfig | null }>("/mcps"),
  history: (limit = 50, offset = 0) =>
    fetchJson<{ episodes: Episode[] }>(`/history?limit=${limit}&offset=${offset}`),
  coreMemory: () => fetchJson<{ entries: CoreMemoryEntry[] }>("/memory/core"),
  facts: (limit = 50) => fetchJson<{ facts: Fact[] }>(`/memory/facts?limit=${limit}`),
  settings: () => fetchJson<Settings>("/settings"),

  // Phase 4: Mission Control
  agents: () => fetchJson<{ agents: AgentInfo[] }>("/agents"),
  heartbeats: () => fetchJson<{ heartbeats: HeartbeatEntry[] }>("/heartbeats"),
  costs: (days = 7, agentId?: string, provider?: string) => {
    const params = new URLSearchParams({ days: String(days) });
    if (agentId) params.set("agent_id", agentId);
    if (provider) params.set("provider", provider);
    return fetchJson<{ entries: CostEntry[]; summary: CostSummary }>(`/costs?${params}`);
  },
  tasks: (limit = 50) => fetchJson<{ tasks: TaskCompletion[] }>(`/tasks?limit=${limit}`),
  triggerHeartbeat: (type: string, chatId: number) =>
    postJson<{ success: boolean }>("/heartbeat/trigger", { type, chatId }),
};
