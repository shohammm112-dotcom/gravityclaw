# Voice Notes Support — Design Spec

**Date:** 2026-03-20
**Status:** Draft
**Scope:** Telegram voice note transcription and voice-aware AI responses

---

## Problem

Gravity Claw currently only handles text messages. The user wants to send voice notes and have the bot:
1. Transcribe the voice note (speech-to-text)
2. Show the transcription back to the user
3. Respond intelligently to the content with a conversational tone

## Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Transcription provider | Groq (Whisper large-v3) | Fastest, cheapest, free tier, same Whisper model as OpenAI |
| Response provider | Existing routing (Anthropic/OpenRouter) | Already built, complexity-based routing works on transcribed text |
| Architecture | Voice module + thin handler (Approach 2) | Clean separation, reusable for video notes and 11Labs later |
| Groq API key | Required env var | Core feature; switch to optional if rate-limited |
| Telegram file download | Raw fetch to Telegram API URL | No extra dependency (`@grammyjs/files` not needed) |
| Groq response format | `verbose_json` | Required to get `language` and `duration` metadata |
| Video notes | Out of scope for now | Future addition |
| Audio response (11Labs) | Out of scope for now | Future addition; architecture designed to accommodate it |

## Data Flow

```
User sends voice note on Telegram
  -> grammY receives message:voice
  -> Auth guard (existing, no change)
  -> bot.ts handler:
      1. Send typing indicator via onThinking callback
      2. ctx.getFile() -> get file_path
      3. fetch(`https://api.telegram.org/file/bot<token>/<file_path>`) -> OGG buffer
  -> voice.ts: transcribeVoice(buffer)
      1. Wrap buffer: new File([buffer], "voice.ogg", { type: "audio/ogg" })
      2. Groq whisper API (response_format: verbose_json)
      3. Return { text, language, duration }
  -> runAgent(transcribedText, onThinking, { source: "voice" })
      -> getSystemPrompt("voice") appends voice-mode addendum
      -> Same routing logic (Anthropic/OpenRouter based on content)
  -> bot.ts formats reply (handler-level formatting, not model-level):
      📝 *You said:* "transcribed text here"

      AI response here
  -> Send to user
```

**Note on routing:** Transcribed voice text tends to be casual and short, so it will often route to the simple model (OpenRouter). This is intentional — most voice messages are quick questions/comments.

## Files Changed

### New Files

#### `src/voice.ts`
- Exports `transcribeVoice(buffer: Buffer): Promise<TranscriptionResult>`
- `TranscriptionResult` type: `{ text: string; language: string; duration: number }`
- Uses Groq SDK with `response_format: "verbose_json"` to get all metadata fields
- Buffer must be wrapped as `new File([buffer], "voice.ogg", { type: "audio/ogg" })` for the Groq SDK
- Single responsibility: audio buffer in, transcription metadata out
- Future: 11Labs `generateSpeech()` will live here too

### Modified Files

#### `src/config.ts`
- Add `groqApiKey: requireEnv("GROQ_API_KEY")`
- Add `whisperModel: process.env.WHISPER_MODEL || "whisper-large-v3"` (follows existing pattern for `complexModel`/`simpleModel`)

#### `.env.example`
- Add `GROQ_API_KEY=`

#### `package.json`
- Add `groq-sdk` dependency

#### `src/bot.ts`
- Add `bot.on("message:voice", ...)` handler before the text handler
- Handler passes `onThinking` callback for typing indicator (same pattern as text handler)
- Handler calls `transcribeVoice()`, then `runAgent()` with source option
- Formats reply with transcription header (handler-level) + AI response

#### `src/agent.ts`
- `runAgent()` signature becomes: `runAgent(userMessage, onThinking?, options?: { source?: "voice" | "text" })`
- Third parameter added (existing `onThinking` callback stays as second param — no breaking change)
- `source` is passed through to `runAnthropicAgent()` and `runOpenRouterAgent()` internal functions
- Both internal functions pass `source` to `getSystemPrompt()`

#### `src/prompt.ts`
- `getSystemPrompt()` accepts optional parameter: `getSystemPrompt(source?: "voice" | "text")`
- When `source === "voice"`, appends voice-mode addendum to the system prompt:
  "The user sent this as a voice message. Respond conversationally — concise, natural phrasing. Avoid heavy markdown formatting like tables or complex lists."

## Logging

Follow existing emoji-prefix console.log pattern:

```
🎤 [Voice] Transcribing 5s voice note...
🎤 [Voice] Transcription: "Hey what time is it" (en, 5.2s)
🧭 Route: openrouter (no complexity signals detected)
```

## Response Format

When replying to a voice note, the bot sends a single text message:

```
📝 *You said:* "Hey, what time is it right now?"

It's currently 3:45 PM IST on Thursday, March 20th.
```

- The `📝 *You said:*` header is formatted by the `bot.ts` handler, not the AI model
- AI response follows after a blank line
- The voice-mode system prompt ensures the AI's response style is conversational (no heavy markdown)

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Groq API fails / rate limited | Reply with "Sorry, I couldn't process your voice note right now. Try again or send a text message." |
| Transcription returns empty text | Reply with "I couldn't make out what you said. Could you try again?" |
| Voice note too long (>25MB Telegram limit) | Telegram handles this — won't reach the bot |
| Agent response fails after successful transcription | Show transcription, then the error message |

## Future Extensibility

The `voice.ts` module is designed as the single home for all audio-related logic:
- **Video notes:** Same `transcribeVoice()` function, different grammY handler (`message:video_note`)
- **11Labs output:** Add `generateSpeech(text: string): Promise<Buffer>` to `voice.ts`, call it from `bot.ts` after getting the AI response, send as voice message reply
- **Source-aware routing:** The `source` option on `runAgent()` can be extended to other input types

## Out of Scope

- Conversation history / multi-turn context
- Video note handling
- Audio responses (11Labs TTS)
- Language-specific routing based on detected language
- Voice note forwarding or transcription-only mode
