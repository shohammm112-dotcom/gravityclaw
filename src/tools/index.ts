import * as getCurrentTime from "./get_current_time.js";
import type Anthropic from "@anthropic-ai/sdk";

// ── Tool Registry ─────────────────────────────────────────────────────
// Central registry for all tools. Add new tools here and they
// automatically become available to the agent.

interface ToolEntry {
  definition: Anthropic.Tool;
  openaiDefinition: { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };
  execute: (input: Record<string, unknown>) => string | Promise<string>;
}

/** All registered tools */
const registry: ToolEntry[] = [
  {
    definition: getCurrentTime.definition as Anthropic.Tool,
    openaiDefinition: getCurrentTime.openaiDefinition,
    execute: getCurrentTime.execute as ToolEntry["execute"],
  },
];

/** Anthropic-format tool definitions */
export const anthropicTools: Anthropic.Tool[] = registry.map((t) => t.definition);

/** OpenAI-format tool definitions (for OpenRouter) */
export const openaiTools = registry.map((t) => t.openaiDefinition);

/** Execute a tool by name. Returns the string result or an error message. */
export async function executeTool(
  name: string,
  input: Record<string, unknown>
): Promise<string> {
  const entry = registry.find((t) => t.definition.name === name);
  if (!entry) {
    return JSON.stringify({ error: `Unknown tool: ${name}` });
  }

  try {
    return await entry.execute(input);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return JSON.stringify({ error: `Tool "${name}" failed: ${message}` });
  }
}
