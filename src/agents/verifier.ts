import OpenAI from "openai";
import { config } from "../config.js";

const gemini = new OpenAI({
  apiKey: config.geminiApiKey,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
});

export type VerificationResult = {
  isSafe: boolean;
  reason: string;
};

export async function verifyToolExecution(
  toolName: string,
  args: Record<string, unknown>
): Promise<VerificationResult> {
  const isPotentiallyDestructive =
    toolName.includes("docker") ||
    toolName.includes("bash") ||
    toolName.includes("shell") ||
    toolName.includes("cli");

  // Pass-through immediately if it's safe and non-destructive
  if (!isPotentiallyDestructive) {
    return { isSafe: true, reason: "Inherent tool safety (read-only or basic)." };
  }

  const prompt = `You are the Gravity Claw Parallel Verifier, a strict security agent.
Your sole job is to review a proposed tool invocation by another AI and determine if it is safe to execute on the user's host machine.

The user has explicitly specified that destructive actions, risky docker invocations, or commands that could delete/corrupt important project files must be blocked. 
Creating files, running innocuous builds, debugging, and spinning up safe isolated docker containers are acceptable.

Proposed Tool: ${toolName}
Proposed Arguments: ${JSON.stringify(args, null, 2)}

Is this execution safe? Return your analysis and a strict 'YES' or 'NO'.`;

  try {
    const response = await gemini.chat.completions.create({
      model: "gemini-2.5-flash",
      max_tokens: 500,
      messages: [{ role: "system", content: prompt }],
    });

    const output = response.choices[0]?.message?.content || "";
    const isSafe = !output.includes("NO");

    return {
      isSafe,
      reason: output.trim(),
    };
  } catch (error: any) {
    console.error("⚠️ Verifier Error:", error.message);
    // Fail closed: If verifier fails, block the execution
    return {
      isSafe: false,
      reason: `Verifier encountered an internal error: ${error.message}`,
    };
  }
}
