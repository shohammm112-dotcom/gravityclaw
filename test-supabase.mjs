import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;

if (!url || !key) {
  console.log("ERROR: SUPABASE_URL or SUPABASE_SERVICE_KEY not set");
  process.exit(1);
}

const db = createClient(url, key);
console.log("Supabase URL:", url);

const tables = ["episodes", "facts", "cost_log", "task_completions"];

for (const table of tables) {
  const { data, error } = await db.from(table).select("*").limit(1);
  if (error) {
    console.log(`❌ ${table}: ${error.message} (code: ${error.code}, hint: ${error.hint || "none"})`);
  } else {
    console.log(`✅ ${table}: OK (${data?.length ?? 0} sample rows)`);
  }
}

process.exit(0);
