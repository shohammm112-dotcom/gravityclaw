import { useCallback, useState } from "react";
import { PageHeader } from "../components/layout/PageHeader";
import { ProviderStatus } from "../components/settings/ProviderStatus";
import { ConfigDisplay } from "../components/settings/ConfigDisplay";
import { GlassCard } from "../components/ui/GlassCard";
import { StatusBadge } from "../components/ui/StatusBadge";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { useFetch } from "../hooks/useFetch";
import { api } from "../lib/api";
import { Play, CheckCircle, XCircle, Clock } from "lucide-react";
import type { AgentInfo, HeartbeatEntry } from "../lib/types";

const CRON_DEFINITIONS = [
  { type: "accountability", schedule: "Daily 08:00 IST", label: "Accountability Check" },
  { type: "morning_priorities", schedule: "Daily 07:00 IST", label: "Morning Priorities" },
  { type: "checkup", schedule: "Every 6h", label: "Status Checkup" },
  { type: "progress_update", schedule: "Every 3h", label: "Progress Update" },
  { type: "evening_review", schedule: "Daily 21:00 IST", label: "Evening Review" },
  { type: "maintenance", schedule: "Daily 03:00 IST", label: "Maintenance (silent)" },
  { type: "weekly_review", schedule: "Sunday 09:00 IST", label: "Weekly Review" },
];

function AgentConfigSection({ agents }: { agents: AgentInfo[] }) {
  return (
    <GlassCard className="p-5">
      <h3 className="text-sm font-semibold text-zinc-100 mb-3">Active Agents</h3>
      <div className="space-y-2">
        {agents.map((agent) => (
          <div key={agent.id} className="flex items-center justify-between py-1.5">
            <span className="text-sm text-zinc-300 capitalize">{agent.id}</span>
            <div className="flex items-center gap-3">
              <span className="text-xs text-zinc-500">{agent.defaultTier}</span>
              <StatusBadge
                status={agent.active ? "active" : "inactive"}
                label={agent.active ? "Active" : "Inactive"}
              />
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}

function CronStatusSection({ heartbeats }: { heartbeats: HeartbeatEntry[] }) {
  // Determine which crons have fired recently
  const recentTypes = new Set(heartbeats.map((h) => h.type));

  return (
    <GlassCard className="p-5">
      <h3 className="text-sm font-semibold text-zinc-100 mb-3">Cron Jobs</h3>
      <div className="space-y-2">
        {CRON_DEFINITIONS.map((cron) => {
          const fired = recentTypes.has(cron.type);
          return (
            <div key={cron.type} className="flex items-center justify-between py-1.5">
              <div>
                <span className="text-sm text-zinc-300">{cron.label}</span>
                <span className="text-xs text-zinc-600 ml-2">{cron.schedule}</span>
              </div>
              <StatusBadge
                status={fired ? "active" : "inactive"}
                label={fired ? "Firing" : "Waiting"}
              />
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}

function HeartbeatLogSection({ heartbeats }: { heartbeats: HeartbeatEntry[] }) {
  const recent = heartbeats.slice(0, 20);

  return (
    <GlassCard className="p-5">
      <h3 className="text-sm font-semibold text-zinc-100 mb-3">Recent Heartbeats</h3>
      {recent.length === 0 ? (
        <p className="text-xs text-zinc-500">No heartbeats recorded yet.</p>
      ) : (
        <div className="space-y-1.5">
          {recent.map((hb, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              {hb.success ? (
                <CheckCircle size={12} className="text-emerald-400" />
              ) : (
                <XCircle size={12} className="text-red-400" />
              )}
              <span className="text-zinc-400 capitalize">{hb.type}</span>
              <span className="text-zinc-600 ml-auto flex items-center gap-1">
                <Clock size={10} />
                {new Date(hb.timestamp).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

function HeartbeatTriggerSection() {
  const [triggering, setTriggering] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const trigger = async (type: string) => {
    setTriggering(type);
    setResult(null);
    try {
      await api.triggerHeartbeat(type, 0);
      setResult(`Triggered "${type}" successfully`);
    } catch (err) {
      setResult(`Failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTriggering(null);
    }
  };

  return (
    <GlassCard className="p-5">
      <h3 className="text-sm font-semibold text-zinc-100 mb-3">Manual Trigger</h3>
      <div className="flex flex-wrap gap-2">
        {CRON_DEFINITIONS.filter((c) => c.type !== "maintenance").map((cron) => (
          <button
            key={cron.type}
            onClick={() => trigger(cron.type)}
            disabled={triggering !== null}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors disabled:opacity-50"
          >
            <Play size={10} />
            {cron.label}
          </button>
        ))}
      </div>
      {result && (
        <p className="text-xs text-zinc-400 mt-2">{result}</p>
      )}
    </GlassCard>
  );
}

export function SettingsPage() {
  const { data, loading, error } = useFetch(useCallback(() => api.settings(), []));
  const { data: agentsData } = useFetch(useCallback(() => api.agents(), []));
  const { data: heartbeatsData } = useFetch(useCallback(() => api.heartbeats(), []));

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <PageHeader
        title="Settings"
        description="View current configuration, agent status, and cron jobs."
      />

      {loading && (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {data && (
        <div className="grid gap-4 max-w-2xl">
          <ConfigDisplay settings={data} />
          <ProviderStatus providers={data.providers} />
          {agentsData && <AgentConfigSection agents={agentsData.agents} />}
          {heartbeatsData && (
            <>
              <CronStatusSection heartbeats={heartbeatsData.heartbeats} />
              <HeartbeatLogSection heartbeats={heartbeatsData.heartbeats} />
            </>
          )}
          <HeartbeatTriggerSection />
        </div>
      )}
    </div>
  );
}
