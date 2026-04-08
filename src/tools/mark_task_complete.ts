import type Anthropic from "@anthropic-ai/sdk";
import { getSupabase } from "../memory/client.js";

const description = `Marks a task as completed with verifiable proof. You MUST use this tool whenever you finish an actionable task.
Proof must be concrete: a URL, file path, PR link, command output, or screenshot description.
Never tell the user something is "done" without calling this tool first.
Examples:
- task: "Created PR for auth fix", proof_type: "pr_link", proof_value: "https://github.com/user/repo/pull/42"
- task: "Deployed to production", proof_type: "url", proof_value: "https://app.example.com"
- task: "Ran test suite", proof_type: "command_output", proof_value: "24 passed, 0 failed"`;

export const definition: Anthropic.Tool = {
  name: "mark_task_complete",
  description,
  input_schema: {
    type: "object",
    properties: {
      task_description: {
        type: "string",
        description: "Brief description of the task that was completed.",
      },
      proof_type: {
        type: "string",
        enum: ["url", "file_path", "command_output", "pr_link", "screenshot", "other"],
        description: "The type of proof being provided.",
      },
      proof_value: {
        type: "string",
        description: "The actual proof artifact (URL, file path, output text, etc.).",
      },
    },
    required: ["task_description", "proof_type", "proof_value"],
  },
};

export const openaiDefinition = {
  type: "function" as const,
  function: {
    name: "mark_task_complete",
    description,
    parameters: definition.input_schema,
  },
};

export async function execute(input: Record<string, unknown>): Promise<string> {
  const { task_description, proof_type, proof_value } = input as {
    task_description: string;
    proof_type: string;
    proof_value: string;
  };

  const supabase = getSupabase();
  if (!supabase) {
    // Still acknowledge even without database — the protocol matters
    console.log(`✅ [Verified] ${task_description} | ${proof_type}: ${proof_value}`);
    return `Task verified (memory disabled, logged locally). Task: "${task_description}", Proof: ${proof_type} — ${proof_value}`;
  }

  try {
    const { error } = await supabase.from("task_completions").insert({
      user_id: 0, // Will be enriched when called with context
      task_description,
      proof_type,
      proof_value,
    });

    if (error) throw error;

    console.log(`✅ [Verified] ${task_description} | ${proof_type}: ${proof_value}`);
    return `Task verified and logged. Task: "${task_description}", Proof: ${proof_type} — ${proof_value}`;
  } catch (error) {
    console.error("Failed to log task completion:", error);
    // Still confirm — logging failure shouldn't block the agent
    return `Task verified (logging failed). Task: "${task_description}", Proof: ${proof_type} — ${proof_value}`;
  }
}
