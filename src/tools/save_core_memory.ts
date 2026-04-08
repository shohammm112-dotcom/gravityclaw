import type Anthropic from "@anthropic-ai/sdk";
import { upsertCoreMemory } from "../memory/index.js";

const description = `Saves core information about the user to long-term memory.
You MUST use this tool to save facts you discover about the user during the /setup interview or during normal conversation.
Facts should be concise key-value pairs representing the user's core identity.
Examples of keys: Name, Occupation, Location, Goals, Preferences, Hobbies.
Examples of values: "<YourName>", "Software Engineer", "New York", "Build a successful startup", "Dark mode, concise answers".`;

export const definition: Anthropic.Tool = {
  name: "save_core_memory",
  description,
  input_schema: {
    type: "object",
    properties: {
      key: {
        type: "string",
        description: "The category or key of the fact (e.g., 'Name', 'Occupation', 'Location', 'Goals', 'Preferences'). Keep it under 50 chars.",
      },
      value: {
        type: "string",
        description: "The value or details of the fact. Keep it as concise as possible but complete (e.g., 'Software Engineer').",
      },
    },
    required: ["key", "value"],
  },
};

export const openaiDefinition = {
  type: "function" as const,
  function: {
    name: "save_core_memory",
    description,
    parameters: definition.input_schema,
  },
};

export async function execute(input: Record<string, unknown>): Promise<string> {
  const { key, value } = input as { key: string; value: string };

  try {
    await upsertCoreMemory(key, value);
    return `Successfully saved fact about the user. Key: "${key}", Value: "${value}". You can acknowledge this to the user.`;
  } catch (error) {
    console.error("Failed to save core memory:", error);
    return `Error saving core memory: ${error instanceof Error ? error.message : String(error)}`;
  }
}
