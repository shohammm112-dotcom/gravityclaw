import { useCallback } from "react";
import { PageHeader } from "../components/layout/PageHeader";
import { GlassCard } from "../components/ui/GlassCard";
import { StatusBadge } from "../components/ui/StatusBadge";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { useFetch } from "../hooks/useFetch";
import { api } from "../lib/api";
import { Bot, Code, User, Search } from "lucide-react";
import type { AgentInfo } from "../lib/types";

const AGENT_ICONS: Record<string, typeof Bot> = {
  coordinator: Bot,
  dev: Code,
  personal: User,
  research: Search,
};

const TIER_COLORS: Record<string, string> = {
  critical: "bg-red-500/20 text-red-400 border-red-500/30",
  complex: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  medium: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  simple: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
};

function AgentCard({ agent }: { agent: AgentInfo }) {
  const Icon = AGENT_ICONS[agent.id] || Bot;
  const tierClass = TIER_COLORS[agent.defaultTier] || TIER_COLORS.simple;

  return (
    <GlassCard className="p-5">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-indigo-500/15 flex items-center justify-center">
            <Icon size={20} className="text-indigo-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100 capitalize">{agent.id}</h3>
            <span className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-medium border ${tierClass}`}>
              {agent.defaultTier}
            </span>
          </div>
        </div>
        <StatusBadge
          status={agent.active ? "active" : "inactive"}
          label={agent.active ? "Active" : "Inactive"}
        />
      </div>

      {agent.soul && (
        <div className="mb-2">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Soul</p>
          <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">{agent.soul}</p>
        </div>
      )}

      {agent.missions && (
        <div>
          <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Missions</p>
          <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">{agent.missions}</p>
        </div>
      )}
    </GlassCard>
  );
}

export function AgentsPage() {
  const { data, loading, error } = useFetch(useCallback(() => api.agents(), []));

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <PageHeader
        title="Agents"
        description="Multi-agent architecture — coordinator and specialist agents."
      />

      {loading && (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 max-w-4xl">
          {data.agents.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </div>
  );
}