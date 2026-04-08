import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;
if (!url || !key) { console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_KEY"); process.exit(1); }

const db = createClient(url, key);

// Check if table already exists
const { data: existing } = await db.from("task_completions").select("id").limit(1);
if (existing !== null) {
  console.log("✅ task_completions table already exists!");
  process.exit(0);
}

// Create via SQL
const sql = `
CREATE TABLE IF NOT EXISTS task_completions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          BIGINT NOT NULL,
  task_description TEXT NOT NULL,
  proof_type       TEXT NOT NULL CHECK (proof_type IN ('url', 'file_path', 'command_output', 'pr_link', 'screenshot', 'other')),
  proof_value      TEXT NOT NULL,
  completed_at     TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_task_completions_user ON task_completions (user_id, completed_at DESC);
`;

const { error } = await db.rpc("exec_sql", { sql_string: sql });
if (error) {
  console.error("❌ RPC exec_sql failed:", error.message);
  console.log("ℹ️  You may need to run this SQL manually in the Supabase SQL Editor.");
  console.log(sql);
} else {
  console.log("✅ task_completions table created successfully!");
}

process.exit(0);
