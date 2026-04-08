import { GlassCard } from "../ui/GlassCard";
import type { McpConfig } from "../../lib/types";

export function ConfigViewer({ config }: { config: McpConfig | null }) {
  if (!config) return null;

  // Redact env values that look like tokens/keys
  const redacted = JSON.parse(JSON.stringify(config));
  if (redacted.mcpServers) {
    for (const server of Object.values(redacted.mcpServers) as any[]) {
      if (server.env) {
        for (const key of Object.keys(server.env)) {
          server.env[key] = "***";
        }
      }
    }
  }

  return (
    <GlassCard className="p-4">
      <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">
        Raw Configuration
      </h3>
      <pre className="text-[11px] text-zinc-500 bg-black/30 rounded-lg p-4 overflow-x-auto">
        {JSON.stringify(redacted, null, 2)}
      </pre>
    </GlassCard>
  );
}
