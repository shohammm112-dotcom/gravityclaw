import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { config } from "./config.js";
import { getSystemPrompt } from "./prompt.js";
import { getAnthropicTools, getOpenAITools, executeTool } from "./tools/index.js";
import { routeMessage, type RouteDecision, type RouteTier } from "./router.js";
import { logUsage } from "./cost.js";
import { classifyMessage } from "./agents/coordinator.js";
import { getAgent, type AgentId, type AgentDefinition } from "./agents/registry.js";
import { verifyToolExecution } from "./agents/verifier.js";

// ── Agent Loop ────────────────────────────────────────────────────────
// Multi-agent architecture with coordinator-first routing:
//   1. Coordinator classifies message → specialist agent ID
//   2. Agent's defaultTier determines provider/model
//   3. Specialist's soul+missions become the system prompt
//   Fallback: regex router if coordinator fails

export type AgentEventType =
  | "thinking" | "routing" | "tool_call" | "tool_result"
  | "content_chunk" | "done" | "error";

export type AgentEvent = {
  type: AgentEventType;
  payload: Record<string, unknown>;
  timestamp: number;
};

export type OnAgentEvent = (event: AgentEvent) => void;

export type AgentOptions = {
  source?: "voice" | "text" | "web";
  memoryContext?: string;
  onEvent?: OnAgentEvent;
  userId?: number;
  sessionId?: string;
  agentId?: AgentId;
};

function emit(options: AgentOptions | undefined, type: AgentEventType, payload: Record<string, unknown>) {
  options?.onEvent?.({ type, timestamp: Date.now(), payload });
}

const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

const openrouter = new OpenAI({
  apiKey: config.openrouterApiKey,
  baseURL: "https://openrouter.ai/api/v1",
});

const gemini = new OpenAI({
  apiKey: config.geminiApiKey,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
});

// ── Gemini agent loop (OpenAI-compatible via Google AI Studio) ──
async function runGeminiAgent(
  userMessage: string,
  model: string,
  onThinking?: () => void,
  options?: AgentOptions,
  agent?: AgentDefinition
): Promise<{ text: string; usage: { prompt: number; completion: number; total: number } }> {
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: getSystemPrompt(options?.source, options?.memoryContext, agent) },
    { role: "user", content: userMessage },
  ];

  let totalPrompt = 0, totalCompletion = 0;

  for (let i = 1; i <= config.maxIterations; i++) {
    console.log(`  🔄 [Gemini] Iteration ${i}/${config.maxIterations}`);
    onThinking?.();
    emit(options, "thinking", { iteration: i, maxIterations: config.maxIterations, provider: "gemini" });

    const response = await gemini.chat.completions.create({
      model,
      max_tokens: 8192,
      messages,
      tools: getOpenAITools(),
    });

    totalPrompt += response.usage?.prompt_tokens ?? 0;
    totalCompletion += response.usage?.completion_tokens ?? 0;

    const choice = response.choices[0];
    if (!choice) return { text: "(No response from Gemini)", usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };

    const msg = choice.message;

    // No tool calls — return the text
    if (choice.finish_reason !== "tool_calls" || !msg.tool_calls?.length) {
      console.log(`  ✅ [Gemini] Done after ${i} iteration(s)`);
      const content = msg.content || "(No response)";
      emit(options, "content_chunk", { content });
      return { text: content, usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };
    }

    // Tool calls — execute and loop
    messages.push(msg);

    for (const call of msg.tool_calls) {
      const args = JSON.parse(call.function.arguments || "{}");
      console.log(`  🔧 Tool: ${call.function.name}(${JSON.stringify(args)})`);
      emit(options, "tool_call", { name: call.function.name, arguments: args, iteration: i });

      // Run parallel verification before execution
      const verification = await verifyToolExecution(call.function.name, args);
      let result: string;
      
      if (!verification.isSafe) {
        console.log(`  🛡️ Verifier Blocked Execution: ${verification.reason}`);
        emit(options, "tool_result", { name: call.function.name, result: "BLOCKED BY SECURITY VERIFIER. Reason: " + verification.reason, iteration: i });
        result = JSON.stringify({ error: "Execution blocked by Parallel Verifier due to security concerns.", details: verification.reason });
      } else {
        result = await executeTool(call.function.name, args);
        console.log(`  📎 Result: ${result.slice(0, 200)}`);
        emit(options, "tool_result", { name: call.function.name, result: result.slice(0, 500), iteration: i });
      }

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: result,
      });
    }
  }

  return { text: "I got stuck in a loop. Could you rephrase?", usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };
}

// ── Anthropic agent loop (disabled — $0 credits) ──
async function runAnthropicAgent(
  userMessage: string,
  onThinking?: () => void,
  options?: AgentOptions,
  agent?: AgentDefinition
): Promise<{ text: string; usage: { prompt: number; completion: number; total: number } }> {
  type Message = Anthropic.MessageParam;
  const messages: Message[] = [{ role: "user", content: userMessage }];

  let totalPrompt = 0, totalCompletion = 0;

  for (let i = 1; i <= config.maxIterations; i++) {
    console.log(`  🔄 [Anthropic] Iteration ${i}/${config.maxIterations}`);
    onThinking?.();
    emit(options, "thinking", { iteration: i, maxIterations: config.maxIterations, provider: "anthropic" });

    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-5-20250929",
      max_tokens: 4096,
      system: getSystemPrompt(options?.source, options?.memoryContext, agent),
      tools: getAnthropicTools(),
      messages,
    });

    totalPrompt += response.usage?.input_tokens ?? 0;
    totalCompletion += response.usage?.output_tokens ?? 0;

    if (response.stop_reason === "end_turn") {
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n\n");
      console.log(`  ✅ [Anthropic] Done after ${i} iteration(s)`);
      const content = text || "(No response)";
      emit(options, "content_chunk", { content });
      return { text: content, usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };
    }

    if (response.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content: response.content });

      const toolBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );

      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const tool of toolBlocks) {
        console.log(`  🔧 Tool: ${tool.name}(${JSON.stringify(tool.input)})`);
        emit(options, "tool_call", { name: tool.name, arguments: tool.input, iteration: i });

        const result = await executeTool(tool.name, tool.input as Record<string, unknown>);
        console.log(`  📎 Result: ${result.slice(0, 200)}`);
        emit(options, "tool_result", { name: tool.name, result: result.slice(0, 500), iteration: i });

        results.push({ type: "tool_result", tool_use_id: tool.id, content: result });
      }

      messages.push({ role: "user", content: results });
      continue;
    }

    const fallback = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n\n");
    return { text: fallback || "(Unexpected response)", usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };
  }

  return { text: "I got stuck in a loop. Could you rephrase?", usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };
}

// ── OpenRouter agent loop (OpenAI-compatible) ──
// Used for both medium and simple tiers with different models.
async function runOpenRouterAgent(
  userMessage: string,
  model: string,
  onThinking?: () => void,
  options?: AgentOptions,
  agent?: AgentDefinition
): Promise<{ text: string; usage: { prompt: number; completion: number; total: number } }> {
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: getSystemPrompt(options?.source, options?.memoryContext, agent) },
    { role: "user", content: userMessage },
  ];

  let totalPrompt = 0, totalCompletion = 0;

  for (let i = 1; i <= config.maxIterations; i++) {
    console.log(`  🔄 [OpenRouter/${model}] Iteration ${i}/${config.maxIterations}`);
    onThinking?.();
    emit(options, "thinking", { iteration: i, maxIterations: config.maxIterations, provider: "openrouter" });

    try {
      // Try with tools first; some free models may not support them
      let response: OpenAI.ChatCompletion;
      try {
        response = await openrouter.chat.completions.create({
          model,
          max_tokens: 4096,
          messages,
          tools: getOpenAITools(),
        });
      } catch (toolErr: unknown) {
        // If tools aren't supported, retry without them
        const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr);
        if (errMsg.includes("tool") || errMsg.includes("function") || errMsg.includes("400")) {
          console.log(`  ⚠️ Model doesn't support tools, retrying without...`);
          response = await openrouter.chat.completions.create({
            model,
            max_tokens: 4096,
            messages,
          });
        } else {
          throw toolErr;
        }
      }

      totalPrompt += response.usage?.prompt_tokens ?? 0;
      totalCompletion += response.usage?.completion_tokens ?? 0;

      const choice = response.choices[0];
      if (!choice) return { text: "(No response from OpenRouter)", usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };

      const msg = choice.message;

      // No tool calls — return the text
      if (choice.finish_reason !== "tool_calls" || !msg.tool_calls?.length) {
        console.log(`  ✅ [OpenRouter/${model}] Done after ${i} iteration(s)`);
        const content = msg.content || "(No response)";
        emit(options, "content_chunk", { content });
        return { text: content, usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };
      }

      // Tool calls — execute and loop
      messages.push(msg);

      for (const call of msg.tool_calls) {
        const args = JSON.parse(call.function.arguments || "{}");
        console.log(`  🔧 Tool: ${call.function.name}(${JSON.stringify(args)})`);
        emit(options, "tool_call", { name: call.function.name, arguments: args, iteration: i });

        const result = await executeTool(call.function.name, args);
        console.log(`  📎 Result: ${result.slice(0, 200)}`);
        emit(options, "tool_result", { name: call.function.name, result: result.slice(0, 500), iteration: i });

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: result,
        });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`  ❌ [OpenRouter/${model}] Error: ${errMsg}`);
      throw err;
    }
  }

  return { text: "I got stuck in a loop. Could you rephrase?", usage: { prompt: totalPrompt, completion: totalCompletion, total: totalPrompt + totalCompletion } };
}

// ── Route decision from agent tier ──
function routeFromTier(tier: RouteTier): RouteDecision {
  switch (tier) {
    case "critical":
    case "complex":
      return { provider: "gemini", tier, reason: "agent default tier" };
    case "medium":
      return { provider: "gemini", tier, reason: "agent default tier" };
    case "simple":
      return { provider: "gemini", tier, reason: "agent default tier" };
  }
}

// ── Public entry point ──
export async function runAgent(
  userMessage: string,
  onThinking?: () => void,
  options?: AgentOptions
): Promise<{ reply: string; route: RouteDecision; agentId?: string }> {
  // Step 1: Determine which agent handles this message
  let agentId: AgentId | undefined = options?.agentId;
  let agent: AgentDefinition | undefined;

  if (!agentId) {
    // Coordinator classifies the message
    try {
      agentId = await classifyMessage(userMessage);
    } catch {
      console.log("  ⚠️ Coordinator failed, falling back to regex router");
    }
  }

  if (agentId) {
    agent = getAgent(agentId);
  }

  // Step 2: Determine route — use agent's default tier if available, else regex fallback
  let route: RouteDecision;
  if (agent) {
    route = routeFromTier(agent.defaultTier);
    console.log(`  🤖 Agent: ${agentId} → ${route.provider} [${route.tier}]`);
  } else {
    route = routeMessage(userMessage);
    console.log(`  🧭 Route (regex fallback): ${route.provider} [${route.tier}] (${route.reason})`);
  }

  emit(options, "routing", { provider: route.provider, tier: route.tier, reason: route.reason, agentId: agentId || "none" });

  const startTime = Date.now();

  // Pick the right model based on tier
  function getModelForRoute(): string {
    switch (route.tier) {
      case "critical":
      case "complex":
        return config.complexModel;
      case "medium":
        return config.mediumModel;
      case "simple":
        return config.simpleModel;
    }
  }

  async function runWithCostTracking(
    runner: () => Promise<{ text: string; usage: { prompt: number; completion: number; total: number } }>,
    provider: string,
    model: string,
    tier: RouteTier
  ): Promise<string> {
    const result = await runner();
    const durationMs = Date.now() - startTime;

    // Fire-and-forget cost logging
    logUsage({
      provider,
      model,
      tier,
      promptTokens: result.usage.prompt,
      completionTokens: result.usage.completion,
      totalTokens: result.usage.total,
      durationMs,
      sessionId: options?.sessionId,
      userId: options?.userId,
      agentId,
    }).catch(() => {}); // never throw from cost logging

    return result.text;
  }

  try {
    let reply: string;
    const model = getModelForRoute();

    if (route.provider === "gemini") {
      reply = await runWithCostTracking(
        () => runGeminiAgent(userMessage, model, onThinking, options, agent),
        "gemini", model, route.tier
      );
    } else if (route.provider === "anthropic") {
      reply = await runWithCostTracking(
        () => runAnthropicAgent(userMessage, onThinking, options, agent),
        "anthropic", "claude-sonnet-4-5-20250929", route.tier
      );
    } else {
      // openrouter — medium or simple tier
      reply = await runWithCostTracking(
        () => runOpenRouterAgent(userMessage, model, onThinking, options, agent),
        "openrouter", model, route.tier
      );
    }

    emit(options, "done", { provider: route.provider, tier: route.tier, agentId: agentId || "none" });
    return { reply, route, agentId };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`  ❌ Agent error (${route.provider}): ${errMsg}`);
    emit(options, "error", { message: errMsg, provider: route.provider });

    // Fallback chain: failed provider → Gemini → OpenRouter (simple)
    if (route.provider !== "gemini") {
      console.log(`  🔄 Falling back to Gemini...`);
      emit(options, "routing", { provider: "gemini", reason: `fallback from ${route.provider}` });
      try {
        const reply = await runWithCostTracking(
          () => runGeminiAgent(userMessage, config.complexModel, onThinking, options, agent),
          "gemini", config.complexModel, "complex"
        );
        emit(options, "done", { provider: "gemini" });
        return { reply, route: { provider: "gemini", tier: "complex", reason: `fallback from ${route.provider}` }, agentId };
      } catch (fallbackErr: unknown) {
        const fbMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        console.error(`  ❌ Gemini fallback also failed: ${fbMsg}`);
        emit(options, "error", { message: fbMsg, provider: "gemini" });
      }
    }

    if (route.provider !== "openrouter") {
      console.log(`  🔄 Falling back to OpenRouter...`);
      emit(options, "routing", { provider: "openrouter", reason: `fallback from ${route.provider}` });
      try {
        const reply = await runWithCostTracking(
          () => runOpenRouterAgent(userMessage, config.simpleModel, onThinking, options, agent),
          "openrouter", config.simpleModel, "simple"
        );
        emit(options, "done", { provider: "openrouter" });
        return { reply, route: { provider: "openrouter", tier: "simple", reason: `fallback from ${route.provider}` }, agentId };
      } catch (fallbackErr: unknown) {
        const fbMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        console.error(`  ❌ OpenRouter fallback also failed: ${fbMsg}`);
        emit(options, "error", { message: fbMsg, provider: "openrouter" });
      }
    }

    throw err;
  }
}
