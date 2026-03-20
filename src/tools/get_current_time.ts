// ── get_current_time tool ─────────────────────────────────────────────

export const definition = {
  name: "get_current_time",
  description:
    "Get the current date and time. Optionally specify a timezone (IANA format, e.g. 'America/New_York'). Returns ISO 8601, human-readable format, and unix timestamp.",
  input_schema: {
    type: "object" as const,
    properties: {
      timezone: {
        type: "string",
        description:
          "IANA timezone name (e.g. 'America/New_York', 'Asia/Kolkata'). Defaults to the system timezone.",
      },
    },
    required: [] as string[],
  },
};

/** OpenAI-format tool definition (for OpenRouter) */
export const openaiDefinition = {
  type: "function" as const,
  function: {
    name: definition.name,
    description: definition.description,
    parameters: {
      type: "object",
      properties: definition.input_schema.properties,
      required: definition.input_schema.required,
    },
  },
};

export function execute(input: { timezone?: string }): string {
  const now = new Date();
  const tz = input.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

  try {
    const formatted = now.toLocaleString("en-US", {
      timeZone: tz,
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "short",
    });

    return JSON.stringify({
      iso: now.toISOString(),
      formatted,
      timezone: tz,
      unix: Math.floor(now.getTime() / 1000),
    });
  } catch {
    return JSON.stringify({
      error: `Invalid timezone: "${tz}". Use IANA format like "America/New_York".`,
    });
  }
}
