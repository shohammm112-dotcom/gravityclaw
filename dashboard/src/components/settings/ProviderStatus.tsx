import { GlassCard } from "../ui/GlassCard";
import { StatusBadge } from "../ui/StatusBadge";

const providerLabels: Record<string, string> = {
  gemini: "Google Gemini",
  anthropic: "Anthropic Claude",
  groq: "Groq (Whisper)",
  elevenlabs: "ElevenLabs (TTS)",
};

export function ProviderStatus({
  providers,
}: {
  providers: Record<string, boolean>;
}) {
  return (
    <GlassCard className="p-4">
      <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">
        API Providers
      </h3>
      <div className="space-y-3">
        {Object.entries(providers).map(([key, configured]) => (
          <div key={key} className="flex items-center justify-between">
            <span className="text-sm text-zinc-300">{providerLabels[key] || key}</span>
            <StatusBadge
              status={configured ? "active" : "inactive"}
              label={configured ? "Configured" : "Not configured"}
            />
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
