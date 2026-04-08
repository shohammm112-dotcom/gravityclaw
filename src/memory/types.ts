// ── Memory System Types ──────────────────────────────────────────────

export interface Episode {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  embedding?: number[];
  created_at: string;
}

export interface Fact {
  id: string;
  content: string;
  category: string;
  confidence: number;
  source_episode_id?: string;
  superseded_by?: string;
  created_at: string;
  updated_at: string;
}

export interface CoreMemoryEntry {
  id: string;
  key: string;
  value: string;
  updated_at: string;
}

export interface SearchResult {
  id: string;
  content: string;
  role?: string;
  session_id?: string;
  category?: string;
  score: number;
  created_at: string;
}

export interface MemoryContext {
  coreMemory: CoreMemoryEntry[];
  relevantFacts: SearchResult[];
  relevantEpisodes: SearchResult[];
  recentMessages: Episode[];
}

export interface ExtractedFact {
  content: string;
  category: string;
}
