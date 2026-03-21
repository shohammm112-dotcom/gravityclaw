import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { config } from "./config.js";
import { getSystemPrompt } from "./prompt.js";
import { anthropicTools, openaiTools, executeTool } from "./tools/index.js";
import { routeMessage, type RouteDecision } from "./router.js";

// ── Agent Loop ────────────────────────────────────────────────────────
// Dual-provider agentic loop:
//   Anthropic (direct SDK) — for complex tasks (supports tools)
//   OpenRouter (OpenAI SDK) — for simple tasks (tools optional)

export type AgentOptions = {
  source?: "voice" | "text";
};

const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

const openrouter = new OpenAI({
  apiKey: config.openrouterApiKey,
  baseURL: "https://openrouter.ai/api/v1",
});

// ── Anthropic agent loop ──
async function runAnthropicAgent(
  userMessage: string,
  onThinking?: () => void,
  options?: AgentOptions
): Promise<string> {
  type Message = Anthropic.MessageParam;
  const messages: Message[] = [{ role: "user", content: userMessage }];

  for (let i = 1; i <= config.maxIterations; i++) {
    console.log(`  🔄 [Anthropic] Iteration ${i}/${config.maxIterations}`);
    onThinking?.();

    const response = await anthropic.messages.create({
      model: config.complexModel,
      max_tokens: 4096,
      system: getSystemPrompt(options?.source),
      tools: anthropicTools,
      messages,
    });

    if (response.stop_reason === "end_turn") {
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n\n");
      console.log(`  ✅ [Anthropic] Done after ${i} iteration(s)`);
      return text || "(No response)";
    }

    if (response.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content: response.content });

      const toolBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );

      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const tool of toolBlocks) {
        console.log(`  🔧 Tool: ${tool.name}(${JSON.stringify(tool.input)})`);
        const result = await executeTool(tool.name, tool.input as Record<string, unknown>);
        console.log(`  📎 Result: ${result.slice(0, 200)}`);
        results.push({ type: "tool_result", tool_use_id: tool.id, content: result });
      }

      messages.push({ role: "user", content: results });
      continue;
    }

    const fallback = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n\n");
    return fallback || "(Unexpected response)";
  }

  return "I got stuck in a loop. Could you rephrase?";
}

// ── OpenRouter agent loop (OpenAI-compatible) ──
async function runOpenRouterAgent(
  userMessage: string,
  onThinking?: () => void,
  options?: AgentOptions
): Promise<string> {
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: getSystemPrompt(options?.source) },
    { role: "user", content: userMessage },
  ];

  for (let i = 1; i <= config.maxIterations; i++) {
    console.log(`  🔄 [OpenRouter] Iteration ${i}/${config.maxIterations}`);
    onThinking?.();

    try {
      // Try with tools first; some free models may not support them
      let response: OpenAI.ChatCompletion;
      try {
        response = await openrouter.chat.completions.create({
          model: config.simpleModel,
          max_tokens: 4096,
          messages,
          tools: openaiTools,
        });
      } catch (toolErr: unknown) {
        // If tools aren't supported, retry without them
        const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr);
        if (errMsg.includes("tool") || errMsg.includes("function") || errMsg.includes("400")) {
          console.log(`  ⚠️ Model doesn't support tools, retrying without...`);
          response = await openrouter.chat.completions.create({
            model: config.simpleModel,
            max_tokens: 4096,
            messages,
          });
        } else {
          throw toolErr;
        }
      }

      const choice = response.choices[0];
      if (!choice) return "(No response from OpenRouter)";

      const msg = choice.message;

      // No tool calls — return the text
      if (choice.finish_reason !== "tool_calls" || !msg.tool_calls?.length) {
        console.log(`  ✅ [OpenRouter] Done after ${i} iteration(s)`);
        return msg.content || "(No response)";
      }

      // Tool calls — execute and loop
      messages.push(msg);

      for (const call of msg.tool_calls) {
        const args = JSON.parse(call.function.arguments || "{}");
        console.log(`  🔧 Tool: ${call.function.name}(${JSON.stringify(args)})`);
        const result = await executeTool(call.function.name, args);
        console.log(`  📎 Result: ${result.slice(0, 200)}`);

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: result,
        });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`  ❌ [OpenRouter] Error: ${errMsg}`);
      throw err;
    }
  }

  return "I got stuck in a loop. Could you rephrase?";
}

// ── Public entry point ──
export async function runAgent(
  userMessage: string,
  onThinking?: () => void,
  options?: AgentOptions
): Promise<{ reply: string; route: RouteDecision }> {
  const route = routeMessage(userMessage);
  console.log(`  🧭 Route: ${route.provider} (${route.reason})`);

  try {
    const reply =
      route.provider === "anthropic"
        ? await runAnthropicAgent(userMessage, onThinking, options)
        : await runOpenRouterAgent(userMessage, onThinking, options);

    return { reply, route };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`  ❌ Agent error (${route.provider}): ${errMsg}`);

    // If OpenRouter fails, try falling back to Anthropic
    if (route.provider === "openrouter") {
      console.log(`  🔄 Falling back to Anthropic...`);
      try {
        const reply = await runAnthropicAgent(userMessage, onThinking, options);
        return { reply, route: { provider: "anthropic", reason: "fallback from openrouter" } };
      } catch (fallbackErr: unknown) {
        const fbMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        console.error(`  ❌ Fallback also failed: ${fbMsg}`);
      }
    }

    throw err;
  }
}
