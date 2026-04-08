import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type Anthropic from "@anthropic-ai/sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_CONFIG_PATH = path.join(__dirname, "..", "..", "mcp.json");
const GLOBAL_CONFIG_PATH = "<YourUsername>/.gemini/antigravity/mcp_config.json";

interface ServerConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

interface McpConfig {
  mcpServers?: Record<string, ServerConfig>;
}

interface ConnectedServer {
  name: string;
  client: Client;
  transport: StdioClientTransport;
  tools: any[];
}

const connectedServers: Map<string, ConnectedServer> = new Map();

/** Internal function to sanitize tool names for LLMs */
function sanitizeToolName(name: string): string {
  // Replace invalid characters with underscores and limit length
  return name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
}

export async function initMcp(): Promise<void> {
  const mergedConfig: McpConfig = { mcpServers: {} };

  // 1. Try passing global config first
  try {
    const globalData = await fs.readFile(GLOBAL_CONFIG_PATH, "utf-8");
    const globalConfig = JSON.parse(globalData);
    if (globalConfig.mcpServers) {
      Object.assign(mergedConfig.mcpServers!, globalConfig.mcpServers);
      console.log(`ℹ️ Loaded global MCP servers from: ${GLOBAL_CONFIG_PATH}`);
    }
  } catch (err: any) {
    if (err.code !== "ENOENT") console.error("⚠️ Error reading global mcp config:", err);
  }

  // 2. Try loading local config to merge/override
  try {
    const localData = await fs.readFile(LOCAL_CONFIG_PATH, "utf-8");
    const localConfig = JSON.parse(localData);
    if (localConfig.mcpServers) {
      Object.assign(mergedConfig.mcpServers!, localConfig.mcpServers);
      console.log(`ℹ️ Loaded local MCP servers (overrides added) from: ${LOCAL_CONFIG_PATH}`);
    }
  } catch (err: any) {
    if (err.code !== "ENOENT") console.error("⚠️ Error reading local mcp config:", err);
  }

  try {
    const config = mergedConfig;

    if (!config.mcpServers || Object.keys(config.mcpServers).length === 0) {
      console.log("ℹ️ No MCP servers defined in configuration file.");
      return;
    }

    for (const [serverName, serverConfig] of Object.entries(config.mcpServers)) {
      console.log(`🔌 Initializing MCP server: ${serverName}...`);
      
      const transport = new StdioClientTransport({
        command: serverConfig.command,
        args: serverConfig.args,
        env: { ...process.env, ...serverConfig.env } as Record<string, string>,
      });

      const client = new Client({ name: "gravityclaw", version: "1.0.0" }, {
        capabilities: {},
      });

      try {
        await client.connect(transport);
        
        // Fetch tools from the MCP Server
        const toolsResponse = await client.listTools();
        connectedServers.set(serverName, {
          name: serverName,
          client,
          transport,
          tools: toolsResponse.tools,
        });

        console.log(`✅ MCP server '${serverName}' connected! Loaded ${toolsResponse.tools.length} tools.`);
      } catch (err) {
        console.error(`❌ Failed to connect MCP server '${serverName}':`, err);
      }
    }
  } catch (err: any) {
    if (err.code === "ENOENT") {
      console.log("ℹ️ No mcp.json found, skipping MCP initialization.");
    } else {
      console.error("⚠️ Error reading mcp.json:", err);
    }
  }
}

/** Get all loaded MCP tools prefixed with their server names to avoid collisions */
export function getMcpTools(): { anthropic: Anthropic.Tool[]; openai: any[] } {
  const anthropicTools: Anthropic.Tool[] = [];
  const openaiTools: any[] = [];

  for (const [serverName, serverData] of connectedServers.entries()) {
    for (const tool of serverData.tools) {
      // Prefix the tool name to ensure uniqueness across servers
      // e.g. 'github__search_repositories'
      const safeToolName = sanitizeToolName(`${serverName}__${tool.name}`);
      
      const description = tool.description 
        ? `[MCP: ${serverName}] ${tool.description}` 
        : `[MCP: ${serverName}] Proxy tool for ${tool.name}`;
      
      anthropicTools.push({
        name: safeToolName,
        description: description.slice(0, 512), // Truncate description if too long
        input_schema: tool.inputSchema as Anthropic.Tool.InputSchema,
      });

      openaiTools.push({
        type: "function",
        function: {
          name: safeToolName,
          description: description.slice(0, 512),
          parameters: tool.inputSchema?.type === "object"
            ? tool.inputSchema
            : { type: "object", properties: {} },
        },
      });
    }
  }

  return { anthropic: anthropicTools, openai: openaiTools };
}

/** Check if a given tool name is an MCP tool */
export function isMcpTool(name: string): boolean {
  return name.includes("__");
}

// ── Metadata exports for API layer ──

export interface McpServerInfo {
  name: string;
  toolCount: number;
  tools: Array<{ name: string; description: string }>;
  status: "connected" | "disconnected";
}

/** Get safe metadata about all connected MCP servers */
export function getConnectedServersInfo(): McpServerInfo[] {
  const result: McpServerInfo[] = [];
  for (const [name, server] of connectedServers.entries()) {
    result.push({
      name,
      toolCount: server.tools.length,
      tools: server.tools.map((t: any) => ({
        name: t.name,
        description: t.description || "",
      })),
      status: "connected",
    });
  }
  return result;
}

/** Read the raw MCP config file (merged) */
export async function getMcpConfig(): Promise<McpConfig | null> {
  const mergedConfig: McpConfig = { mcpServers: {} };
  let found = false;

  try {
    const data = await fs.readFile(GLOBAL_CONFIG_PATH, "utf-8");
    const globalConfig = JSON.parse(data) as McpConfig;
    if (globalConfig.mcpServers) {
      Object.assign(mergedConfig.mcpServers!, globalConfig.mcpServers);
      found = true;
    }
  } catch {}

  try {
    const data = await fs.readFile(LOCAL_CONFIG_PATH, "utf-8");
    const localConfig = JSON.parse(data) as McpConfig;
    if (localConfig.mcpServers) {
      Object.assign(mergedConfig.mcpServers!, localConfig.mcpServers);
      found = true;
    }
  } catch {}

  return found ? mergedConfig : null;
}

/** Execute a tool on the appropriate MCP server */
export async function executeMcpTool(name: string, input: Record<string, unknown>): Promise<string> {
  const splits = name.split("__");
  if (splits.length < 2) return JSON.stringify({ error: `Invalid MCP tool name format: ${name}` });

  const serverName = splits[0];
  const realToolName = splits.slice(1).join("__"); // In case the real tool name had __ in it

  const server = connectedServers.get(serverName);
  if (!server) {
    return JSON.stringify({ error: `MCP Server '${serverName}' is not connected.` });
  }

  try {
    const result = await server.client.callTool({
      name: realToolName,
      arguments: input,
    });

    if (result.isError) {
      return JSON.stringify({ error: "MCP Error: " + JSON.stringify(result.content) });
    }
    
    // Convert content blocks into a cohesive string output
    const contentBlocks = result.content as any[];
    return contentBlocks.map((c: any) => {
      if (c.type === "text") return c.text;
      if (c.type === "resource") return `Resource: ${c.resource.uri}`;
      return JSON.stringify(c);
    }).join("\n");
  } catch (err: any) {
    return JSON.stringify({ error: `MCP Tool Execution Failed: ${err.message || String(err)}` });
  }
}
