import { GlassCard } from "../ui/GlassCard";
import type { Settings } from "../../lib/types";

export function ConfigDisplay({ settings }: { settings: Settings }) {
  const items = [
    { label: "Complex Model", value: settings.complexModel },
    { label: "Simple Model", value: settings.simpleModel },
    { label: "Max Iterations", value: String(settings.maxIterations) },
    { label: "Whisper Model", value: settings.whisperModel },
    { label: "Memory System", value: settings.memoryEnabled ? "Enabled" : "Disabled" },
  ];

  return (
    <GlassCard className="p-4">
      <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">
        Configuration
      </h3>
      <div className="space-y-3">
        {items.map(({ label, value }) => (
          <div key={label} className="flex items-center justify-between">
            <span className="text-sm text-zinc-400">{label}</span>
            <span className="text-sm font-mono text-zinc-300">{value}</span>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
