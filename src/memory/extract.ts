import OpenAI from "openai";
import { config } from "../config.js";
import { getSupabase } from "./client.js";
import { embedForStorage } from "./embed.js";
import type { Episode, ExtractedFact } from "./types.js";

// ── Fact Extraction ──────────────────────────────────────────────────
// After each conversation exchange, extracts salient facts using Gemini
// and deduplicates against existing knowledge before storing.

const gemini = new OpenAI({
  apiKey: config.geminiApiKey,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
});

const EXTRACT_PROMPT = `You are a memory extraction system. Analyze this conversation and extract key facts worth remembering long-term.

Rules:
- Extract ONLY salient, reusable facts (preferences, biographical info, technical context, goals, opinions)
- Skip greetings, filler, small talk, and ephemeral details
- Each fact should be a standalone statement (e.g., "User prefers TypeScript over JavaScript")
- Categorize each fact: preference, biographical, technical, opinion, goal, or general
- If no meaningful facts exist, return an empty array
- Be concise — one sentence per fact

Return ONLY valid JSON: [{"content": "...", "category": "..."}]
If no facts to extract, return: []`;

export async function extractFacts(
  recentMessages: Episode[]
): Promise<ExtractedFact[]> {
  if (recentMessages.length < 2) return [];

  const conversation = recentMessages
    .map((m) => `${m.role}: ${m.content}`)
    .join("\n");

  try {
    const response = await gemini.chat.completions.create({
      model: config.complexModel,
      max_tokens: 1024,
      temperature: 0.1,
      messages: [
        { role: "system", content: EXTRACT_PROMPT },
        { role: "user", content: conversation },
      ],
    });

    const text = response.choices[0]?.message?.content?.trim() || "[]";

    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const facts: ExtractedFact[] = JSON.parse(jsonMatch[0]);
    return facts.filter((f) => f.content && f.category);
  } catch (err) {
    console.error("⚠️  Fact extraction failed:", err);
    return [];
  }
}

// ── Deduplicate & Store Facts ────────────────────────────────────────

export async function deduplicateAndStoreFacts(
  facts: ExtractedFact[],
  sourceEpisodeId?: string
): Promise<void> {
  const db = getSupabase();
  if (!db || facts.length === 0) return;

  for (const fact of facts) {
    try {
      const embedding = await embedForStorage(fact.content);
      const embeddingStr = `[${embedding.join(",")}]`;

      // Check for similar existing facts
      const { data: similar } = await db.rpc("find_similar_facts", {
        query_embedding: embeddingStr,
        similarity_threshold: 0.85,
        match_count: 1,
      });

      if (similar && similar.length > 0) {
        // Update existing fact (supersede old, insert new)
        const oldId = similar[0].id;
        const { data: newFact } = await db
          .from("facts")
          .insert({
            content: fact.content,
            category: fact.category,
            embedding: embeddingStr,
            source_episode_id: sourceEpisodeId,
            confidence: 1.0,
          })
          .select("id")
          .single();

        if (newFact) {
          await db
            .from("facts")
            .update({ superseded_by: newFact.id })
            .eq("id", oldId);
          console.log(`  🔄 Updated fact: "${fact.content.slice(0, 60)}..."`);
        }
      } else {
        // Insert new fact
        await db.from("facts").insert({
          content: fact.content,
          category: fact.category,
          embedding: embeddingStr,
          source_episode_id: sourceEpisodeId,
          confidence: 1.0,
        });
        console.log(`  💾 New fact: "${fact.content.slice(0, 60)}..."`);
      }
    } catch (err) {
      console.error(`⚠️  Failed to store fact "${fact.content.slice(0, 40)}":`, err);
    }
  }
}

// ── Process Conversation (extract + deduplicate + store) ─────────────

export async function processConversation(
  recentMessages: Episode[],
  lastEpisodeId?: string
): Promise<void> {
  const facts = await extractFacts(recentMessages);
  if (facts.length > 0) {
    console.log(`  🧠 Extracted ${facts.length} fact(s)`);
    await deduplicateAndStoreFacts(facts, lastEpisodeId ?? undefined);
  }
}
