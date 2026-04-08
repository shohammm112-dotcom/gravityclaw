import OpenAI from "openai";
import { config } from "../config.js";
import { getAgent, getSpecialistIds, isAgentActive, type AgentId } from "./registry.js";

// ── Coordinator Agent ──────────────────────────────────────────────────
// Makes a single cheap LLM call to classify which specialist should
// handle the user's message. Fast, deterministic, max_tokens: 10.

const gemini = new OpenAI({
  apiKey: config.geminiApiKey,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
});

/** Classify a user message and return the specialist agent ID. */
export async function classifyMessage(userMessage: string): Promise<AgentId> {
  const specialistIds = getSpecialistIds();
  const coordinator = getAgent("coordinator");

  if (!coordinator || specialistIds.length === 0) {
    console.log("  ⚠️ [Coordinator] No agents loaded, defaulting to personal");
    return "personal";
  }

  // If only one specialist is active, skip the LLM call
  if (specialistIds.length === 1) {
    console.log(`  🧭 [Coordinator] Only one agent active: ${specialistIds[0]}`);
    return specialistIds[0];
  }

  try {
    const response = await gemini.chat.completions.create({
      model: "gemini-2.0-flash",
      max_tokens: 10,
      temperature: 0,
      messages: [
        { role: "system", content: coordinator.soul },
        { role: "user", content: userMessage },
      ],
    });

    const raw = response.choices[0]?.message?.content?.trim().toLowerCase() || "";
    // Extract just the agent ID from the response (handle extra whitespace/punctuation)
    const parsed = raw.replace(/[^a-z]/g, "") as AgentId;

    if (isAgentActive(parsed) && parsed !== "coordinator") {
      console.log(`  🧭 [Coordinator] Classified as: ${parsed}`);
      return parsed;
    }

    // Try partial match (e.g. "development" → "dev")
    if (raw.includes("dev")) return logAndReturn("dev", raw);
    if (raw.includes("research")) return logAndReturn("research", raw);
    if (raw.includes("personal")) return logAndReturn("personal", raw);

    console.log(`  ⚠️ [Coordinator] Unrecognized response "${raw}", defaulting to personal`);
    return "personal";
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`  ❌ [Coordinator] Classification failed: ${errMsg}, defaulting to personal`);
    return "personal";
  }
}

function logAndReturn(id: AgentId, raw: string): AgentId {
  console.log(`  🧭 [Coordinator] Classified as: ${id} (parsed from "${raw}")`);
  return id;
}
