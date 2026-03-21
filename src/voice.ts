import Groq, { toFile } from "groq-sdk";
import { config } from "./config.js";

// ── Voice Processing ─────────────────────────────────────────────────
// Handles speech-to-text via Groq Whisper.
// Future: 11Labs text-to-speech will live here too.

const groq = new Groq({ apiKey: config.groqApiKey });

export type TranscriptionResult = {
  text: string;
  language: string;
  duration: number;
};

// Groq's verbose_json response includes these fields at runtime,
// but the SDK's Transcription type only declares `text`.
interface VerboseTranscription {
  text: string;
  language?: string;
  duration?: number;
}

/**
 * Transcribe an audio buffer using Groq Whisper.
 * Accepts OGG/Opus buffers (Telegram voice note format).
 * Uses toFile() from groq-sdk for Node version portability.
 */
export async function transcribeVoice(
  buffer: Buffer
): Promise<TranscriptionResult> {
  const file = await toFile(buffer, "voice.ogg", { type: "audio/ogg" });

  const response = await groq.audio.transcriptions.create({
    file,
    model: config.whisperModel,
    response_format: "verbose_json",
  }) as VerboseTranscription;

  return {
    text: response.text || "",
    language: response.language || "unknown",
    duration: response.duration || 0,
  };
}
