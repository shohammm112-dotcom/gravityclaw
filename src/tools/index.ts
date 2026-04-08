import * as getCurrentTime from "./get_current_time.js";
import * as saveCoreMemory from "./save_core_memory.js";
import * as markTaskComplete from "./mark_task_complete.js";
import * as cliSubagent from "./cli_subagent.js";
import type Anthropic from "@anthropic-ai/sdk";
import { getMcpTools, isMcpTool, executeMcpTool } from "../mcp/index.js";

// ── Tool Registry ─────────────────────────────────────────────────────
// Central registry for all tools. Add new tools here and they
// automatically become available to the agent.

interface ToolEntry {
  definition: Anthropic.Tool;
  openaiDefinition: { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };
  execute: (input: Record<string, unknown>) => string | Promise<string>;
}

/** All registered native tools */
const registry: ToolEntry[] = [
  {
    definition: getCurrentTime.definition as Anthropic.Tool,
    openaiDefinition: getCurrentTime.openaiDefinition,
    execute: getCurrentTime.execute as ToolEntry["execute"],
  },
  {
    definition: saveCoreMemory.definition as Anthropic.Tool,
    openaiDefinition: saveCoreMemory.openaiDefinition,
    execute: saveCoreMemory.execute as ToolEntry["execute"],
  },
  {
    definition: markTaskComplete.definition as Anthropic.Tool,
    openaiDefinition: markTaskComplete.openaiDefinition,
    execute: markTaskComplete.execute as ToolEntry["execute"],
  },
  {
    definition: cliSubagent.definition as Anthropic.Tool,
    openaiDefinition: cliSubagent.openaiDefinition,
    execute: cliSubagent.execute as ToolEntry["execute"],
  },
];

/** Get all Anthropic-format tool definitions (native + MCP) */
export function getAnthropicTools(): Anthropic.Tool[] {
  const nativeTools = registry.map((t) => t.definition);
  const mcpTools = getMcpTools().anthropic;
  return [...nativeTools, ...mcpTools];
}

/** Get all OpenAI-format tool definitions (native + MCP) */
export function getOpenAITools(): any[] {
  const nativeTools = registry.map((t) => t.openaiDefinition);
  const mcpTools = getMcpTools().openai;
  return [...nativeTools, ...mcpTools];
}

/** Execute a tool by name. Returns the string result or an error message. */
export async function executeTool(
  name: string,
  input: Record<string, unknown>
): Promise<string> {
  if (isMcpTool(name)) {
    return await executeMcpTool(name, input);
  }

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
