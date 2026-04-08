import { getMcpTools, executeMcpTool } from "./mcp/index.js";

async function main() {
  console.log("Loading MCP Tools...");
  const rawTools = getMcpTools();
  const tools = rawTools.openai;
  console.log(`Loaded ${tools.length} MCP tools.`);
  
  const toolNames = tools.map(t => t.function.name);
  console.log("\nAvailable Tools (Subset):");
  console.log(toolNames.filter((name: string) => 
    name.includes('github') || 
    name.includes('vercel') || 
    name.includes('context7') || 
    name.includes('stitch')
  ));

  // Test Context7
  console.log("\n--- Testing Context7 (Retrieving React Docs) ---");
  try {
    const result = await executeMcpTool("context7__resolve-library-id", {
      query: "react",
      libraryName: "react" // just testing if the tool executes
    });
    console.log("Context7 Result:", result.slice(0, 300) + "...");
  } catch (err: any) {
    console.error("Context7 Test Failed:", err.message);
  }

  process.exit(0);
}

main().catch(console.error);
