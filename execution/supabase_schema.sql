-- ══════════════════════════════════════════════════════════════════════
-- Gravity Claw Memory System — Supabase Schema
-- Run this in the Supabase SQL Editor (Dashboard → SQL Editor → New Query)
-- ══════════════════════════════════════════════════════════════════════

-- 1. Enable pgvector extension for semantic search
CREATE EXTENSION IF NOT EXISTS vector;

-- ── Episodes: every message ever exchanged ──────────────────────────
CREATE TABLE episodes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content    TEXT NOT NULL,
  embedding  VECTOR(768),
  content_tsv TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for fast retrieval
CREATE INDEX idx_episodes_embedding ON episodes USING hnsw (embedding vector_cosine_ops);
CREATE INDEX idx_episodes_tsv       ON episodes USING gin (content_tsv);
CREATE INDEX idx_episodes_session   ON episodes (session_id, created_at);
CREATE INDEX idx_episodes_created   ON episodes (created_at DESC);

-- ── Facts: extracted, deduplicated semantic knowledge ───────────────
CREATE TABLE facts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content           TEXT NOT NULL,
  category          TEXT DEFAULT 'general',
  embedding         VECTOR(768),
  source_episode_id UUID REFERENCES episodes(id) ON DELETE SET NULL,
  superseded_by     UUID REFERENCES facts(id) ON DELETE SET NULL,
  confidence        FLOAT DEFAULT 1.0,
  content_tsv       TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  created_at        TIMESTAMPTZ DEFAULT now(),
  updated_at        TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_facts_embedding ON facts USING hnsw (embedding vector_cosine_ops);
CREATE INDEX idx_facts_tsv       ON facts USING gin (content_tsv);
CREATE INDEX idx_facts_active    ON facts (created_at DESC) WHERE superseded_by IS NULL;

-- ── Core memory: stable identity facts, always in system prompt ─────
CREATE TABLE core_memory (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key        TEXT UNIQUE NOT NULL,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ══════════════════════════════════════════════════════════════════════
-- RPC Functions (called from supabase-js via .rpc())
-- ══════════════════════════════════════════════════════════════════════

-- ── Hybrid search over episodes (semantic + keyword) ────────────────
CREATE OR REPLACE FUNCTION search_episodes(
  query_embedding  VECTOR(768),
  query_text       TEXT,
  match_count      INT   DEFAULT 5,
  semantic_weight  FLOAT DEFAULT 0.7,
  keyword_weight   FLOAT DEFAULT 0.3
)
RETURNS TABLE(
  id         UUID,
  role       TEXT,
  content    TEXT,
  session_id UUID,
  created_at TIMESTAMPTZ,
  score      FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    e.id, e.role, e.content, e.session_id, e.created_at,
    (
      semantic_weight * (1 - (e.embedding <=> query_embedding)) +
      keyword_weight  * COALESCE(ts_rank_cd(e.content_tsv, websearch_to_tsquery('english', query_text)), 0)
    )::FLOAT AS score
  FROM episodes e
  WHERE e.embedding IS NOT NULL
  ORDER BY score DESC
  LIMIT match_count;
$$;

-- ── Hybrid search over active facts ─────────────────────────────────
CREATE OR REPLACE FUNCTION search_facts(
  query_embedding  VECTOR(768),
  query_text       TEXT,
  match_count      INT   DEFAULT 5,
  semantic_weight  FLOAT DEFAULT 0.7,
  keyword_weight   FLOAT DEFAULT 0.3
)
RETURNS TABLE(
  id         UUID,
  content    TEXT,
  category   TEXT,
  confidence FLOAT,
  created_at TIMESTAMPTZ,
  score      FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    f.id, f.content, f.category, f.confidence, f.created_at,
    (
      semantic_weight * (1 - (f.embedding <=> query_embedding)) +
      keyword_weight  * COALESCE(ts_rank_cd(f.content_tsv, websearch_to_tsquery('english', query_text)), 0)
    )::FLOAT AS score
  FROM facts f
  WHERE f.embedding IS NOT NULL
    AND f.superseded_by IS NULL
  ORDER BY score DESC
  LIMIT match_count;
$$;

-- ── Task completions: verification-backed task tracking ──────────────
CREATE TABLE task_completions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          BIGINT NOT NULL,
  task_description TEXT NOT NULL,
  proof_type       TEXT NOT NULL CHECK (proof_type IN ('url', 'file_path', 'command_output', 'pr_link', 'screenshot', 'other')),
  proof_value      TEXT NOT NULL,
  completed_at     TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_task_completions_user ON task_completions (user_id, completed_at DESC);

-- ── Cost log: token usage + cost per API request ────────────────────
CREATE TABLE cost_log (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider        TEXT NOT NULL,                          -- gemini, openrouter, anthropic
  model           TEXT NOT NULL,                          -- actual model ID used
  tier            TEXT NOT NULL CHECK (tier IN ('critical', 'complex', 'medium', 'simple')),
  prompt_tokens   INT NOT NULL DEFAULT 0,
  completion_tokens INT NOT NULL DEFAULT 0,
  total_tokens    INT NOT NULL DEFAULT 0,
  estimated_cost  NUMERIC(10, 6) DEFAULT 0,              -- USD estimate
  session_id      UUID,                                   -- links to episode session
  user_id         BIGINT,
  agent_id        TEXT,                                    -- which specialist agent handled it
  duration_ms     INT,                                    -- wall-clock time for the request
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_cost_log_created  ON cost_log (created_at DESC);
CREATE INDEX idx_cost_log_provider ON cost_log (provider, created_at DESC);
CREATE INDEX idx_cost_log_tier     ON cost_log (tier, created_at DESC);
CREATE INDEX idx_cost_log_user     ON cost_log (user_id, created_at DESC);
CREATE INDEX idx_cost_log_agent    ON cost_log (agent_id, created_at DESC);

-- ── Find similar facts for deduplication ────────────────────────────
CREATE OR REPLACE FUNCTION find_similar_facts(
  query_embedding      VECTOR(768),
  similarity_threshold FLOAT DEFAULT 0.85,
  match_count          INT   DEFAULT 3
)
RETURNS TABLE(
  id         UUID,
  content    TEXT,
  similarity FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    f.id, f.content,
    (1 - (f.embedding <=> query_embedding))::FLOAT AS similarity
  FROM facts f
  WHERE f.superseded_by IS NULL
    AND f.embedding IS NOT NULL
    AND (1 - (f.embedding <=> query_embedding)) > similarity_threshold
  ORDER BY f.embedding <=> query_embedding
  LIMIT match_count;
$$;
