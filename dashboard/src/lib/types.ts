export interface McpServerInfo {
  name: string;
  toolCount: number;
  tools: Array<{ name: string; description: string }>;
  status: "connected" | "disconnected";
}

export interface McpConfig {
  mcpServers?: Record<string, {
    command: string;
    args?: string[];
    env?: Record<string, string>;
  }>;
}

export interface Episode {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface CoreMemoryEntry {
  id: string;
  key: string;
  value: string;
  updated_at: string;
}

export interface Fact {
  id: string;
  content: string;
  category: string;
  confidence: number;
  created_at: string;
  updated_at: string;
}

export interface Settings {
  complexModel: string;
  simpleModel: string;
  maxIterations: number;
  memoryEnabled: boolean;
  whisperModel: string;
  providers: {
    gemini: boolean;
    anthropic: boolean;
    groq: boolean;
    elevenlabs: boolean;
  };
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

export interface AgentStreamEvent {
  type: string;
  data: Record<string, unknown>;
  timestamp: number;
}

// ── Phase 4: Mission Control types ──

export interface AgentInfo {
  id: string;
  soul: string;
  missions: string;
  defaultTier: "critical" | "complex" | "medium" | "simple";
  active: boolean;
}

export interface HeartbeatEntry {
  type: string;
  timestamp: string;
  success: boolean;
}

export interface CostEntry {
  id: string;
  provider: string;
  model: string;
  tier: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost: number;
  agent_id: string | null;
  duration_ms: number;
  created_at: string;
}

export interface CostSummary {
  totalCost: number;
  totalTokens: number;
  requestCount: number;
  byProvider: Record<string, { cost: number; tokens: number; count: number }>;
  byTier: Record<string, { cost: number; tokens: number; count: number }>;
  byAgent: Record<string, { cost: number; tokens: number; count: number }>;
}

export interface TaskCompletion {
  id: string;
  task_description: string;
  proof_type: string;
  proof_value: string;
  completed_at: string;
}
