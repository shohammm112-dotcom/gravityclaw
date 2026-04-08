import Groq, { toFile } from "groq-sdk";
import { config } from "./config.js";

// ── Voice Processing ─────────────────────────────────────────────────
// Speech-to-text via Groq Whisper.
// Text-to-speech via ElevenLabs.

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

// ── Text-to-Speech (ElevenLabs) ──────────────────────────────────────

const ELEVENLABS_DEFAULT_VOICE = "JBFqnCBsd6RMkjVDRZzb"; // "George" — natural male voice
const ELEVENLABS_TTS_URL = "https://api.elevenlabs.io/v1/text-to-speech";

/**
 * Synthesize speech from text using ElevenLabs.
 * Returns an OGG/Opus buffer ready to send as a Telegram voice note.
 */
export async function synthesizeSpeech(
  text: string,
  voiceId: string = ELEVENLABS_DEFAULT_VOICE
): Promise<Buffer> {
  if (!config.elevenLabsApiKey) {
    throw new Error("ELEVENLABS_API_KEY not configured");
  }

  const response = await fetch(`${ELEVENLABS_TTS_URL}/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": config.elevenLabsApiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: "eleven_flash_v2_5",
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
      },
    }),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(`ElevenLabs TTS failed (${response.status}): ${errBody}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

/** Strip [VOICE] tag from agent reply. Returns { wantsVoice, cleanText }. */
export function parseVoiceIntent(reply: string): { wantsVoice: boolean; cleanText: string } {
  const tag = "[VOICE]";
  if (reply.trimStart().startsWith(tag)) {
    return { wantsVoice: true, cleanText: reply.trimStart().slice(tag.length).trimStart() };
  }
  return { wantsVoice: false, cleanText: reply };
}
