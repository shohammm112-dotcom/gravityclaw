# Gravity Claw

Personal Telegram agent. Runtime personality is `soul.md`, loaded by the bot. This file is for the coding agent. Follow it unless the code in front of you disagrees; then say so.

## Run

```bash
npm run dev          # tsx watch src/index.ts
npm run pm2:logs     # after npm run pm2:start
npm run dashboard:dev
```

Copy `.env.example` to `.env`. Required: `TELEGRAM_BOT_TOKEN`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `ALLOWED_USER_IDS`. Missing required keys exit the process. Supabase is optional; without it, memory stays off. Do not commit `.env` or paste tokens into chat, logs, or commits.

## Boundary

- Only Telegram IDs in `ALLOWED_USER_IDS` may talk to the bot. Do not widen that to "make testing easier."
- Model choice lives in `src/router.ts` and `src/config.ts`. Do not hardcode a provider inside a tool.
- Tools go through `src/tools` and MCP under `src/mcp`. Do not add a shell escape or unrestricted filesystem write because a Telegram message asked for it.
- `MAX_ITERATIONS` is a safety cap. Do not remove it to "let the agent finish."
- Voice: Groq Whisper in, ElevenLabs out. ElevenLabs is optional. Do not fail startup if that key is empty.

## Where to look

`src/agent.ts` is the loop. `src/bot.ts` is Telegram. `src/memory` is Supabase. `dashboard/` is the UI. `agents/` holds specialist prompts. Read the file you are about to change. Do not treat `pm2_dump.txt` or `transcript.txt` as source of truth.
