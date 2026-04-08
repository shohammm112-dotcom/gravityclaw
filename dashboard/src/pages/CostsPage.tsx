import { useCallback, useState } from "react";
import { PageHeader } from "../components/layout/PageHeader";
import { GlassCard } from "../components/ui/GlassCard";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { useFetch } from "../hooks/useFetch";
import { api } from "../lib/api";
import { DollarSign, Zap, BarChart3, Clock } from "lucide-react";
import type { CostEntry } from "../lib/types";

const PERIOD_OPTIONS = [
  { label: "1d", days: 1 },
  { label: "7d", days: 7 },
  { label: "30d", days: 30 },
];

function SummaryCard({ icon: Icon, label, value, sub }: {
  icon: typeof DollarSign; label: string; value: string; sub?: string;
}) {
  return (
    <GlassCard className="p-4">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-indigo-500/15 flex items-center justify-center">
          <Icon size={18} className="text-indigo-400" />
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">{label}</p>
          <p className="text-lg font-semibold text-zinc-100">{value}</p>
          {sub && <p className="text-[11px] text-zinc-500">{sub}</p>}
        </div>
      </div>
    </GlassCard>
  );
}

function BreakdownBar({ items, colorMap }: {
  items: Record<string, { cost: number; tokens: number; count: number }>;
  colorMap: Record<string, string>;
}) {
  const total = Object.values(items).reduce((s, v) => s + v.cost, 0);
  if (total === 0) return <p className="text-xs text-zinc-500">No data</p>;

  return (
    <div>
      <div className="flex rounded-md overflow-hidden h-5 mb-2">
        {Object.entries(items).map(([key, val]) => {
          const pct = (val.cost / total) * 100;
          if (pct < 0.5) return null;
          return (
            <div
              key={key}
              className={`${colorMap[key] || "bg-zinc-600"} transition-all`}
              style={{ width: `${pct}%` }}
              title={`${key}: $${val.cost.toFixed(4)} (${pct.toFixed(1)}%)`}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {Object.entries(items).map(([key, val]) => (
          <div key={key} className="flex items-center gap-1.5 text-xs">
            <span className={`h-2.5 w-2.5 rounded-sm ${colorMap[key] || "bg-zinc-600"}`} />
            <span className="text-zinc-400">{key}</span>
            <span className="text-zinc-500">${val.cost.toFixed(4)}</span>
            <span className="text-zinc-600">({val.count})</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const PROVIDER_COLORS: Record<string, string> = {
  gemini: "bg-blue-500",
  anthropic: "bg-amber-500",
  groq: "bg-emerald-500",
};

const TIER_COLORS: Record<string, string> = {
  critical: "bg-red-500",
  complex: "bg-amber-500",
  medium: "bg-blue-500",
  simple: "bg-emerald-500",
};

const AGENT_COLORS: Record<string, string> = {
  coordinator: "bg-zinc-500",
  dev: "bg-cyan-500",
  personal: "bg-pink-500",
  research: "bg-violet-500",
  unknown: "bg-zinc-600",
};

function RecentTable({ entries }: { entries: CostEntry[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-zinc-500 border-b border-white/5">
            <th className="text-left py-2 pr-3 font-medium">Time</th>
            <th className="text-left py-2 pr-3 font-medium">Agent</th>
            <th className="text-left py-2 pr-3 font-medium">Provider</th>
            <th className="text-left py-2 pr-3 font-medium">Model</th>
            <th className="text-right py-2 pr-3 font-medium">Tokens</th>
            <th className="text-right py-2 pr-3 font-medium">Cost</th>
            <th className="text-right py-2 font-medium">Duration</th>
          </tr>
        </thead>
        <tbody>
          {entries.slice(0, 50).map((e) => (
            <tr key={e.id} className="border-b border-white/5 text-zinc-400">
              <td className="py-1.5 pr-3 text-zinc-500">{new Date(e.created_at).toLocaleString()}</td>
              <td className="py-1.5 pr-3">{e.agent_id || "—"}</td>
              <td className="py-1.5 pr-3">{e.provider}</td>
              <td className="py-1.5 pr-3 max-w-[200px] truncate">{e.model}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{e.total_tokens.toLocaleString()}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">${e.estimated_cost.toFixed(6)}</td>
              <td className="py-1.5 text-right tabular-nums">{e.duration_ms}ms</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CostsPage() {
  const [days, setDays] = useState(7);
  const { data, loading, error } = useFetch(useCallback(() => api.costs(days), [days]));
  const summary = data?.summary;

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <PageHeader
          title="Cost Analytics"
          description="Token usage and estimated costs across providers and agents."
        />
        <div className="flex gap-1 bg-zinc-800/50 rounded-lg p-0.5">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.days}
              onClick={() => setDays(opt.days)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                days === opt.days
                  ? "bg-indigo-500/20 text-indigo-400"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {summary && (
        <div className="space-y-6 max-w-5xl">
          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard
              icon={DollarSign}
              label={`Total Cost (${days}d)`}
              value={`$${summary.totalCost.toFixed(4)}`}
            />
            <SummaryCard
              icon={Zap}
              label="Total Tokens"
              value={summary.totalTokens.toLocaleString()}
            />
            <SummaryCard
              icon={BarChart3}
              label="Avg Cost / Request"
              value={summary.requestCount ? `$${(summary.totalCost / summary.requestCount).toFixed(6)}` : "$0"}
            />
            <SummaryCard
              icon={Clock}
              label="Requests"
              value={String(summary.requestCount)}
            />
          </div>

          {/* Breakdown by Provider */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold text-zinc-100 mb-3">By Provider</h3>
            <BreakdownBar items={summary.byProvider} colorMap={PROVIDER_COLORS} />
          </GlassCard>

          {/* Breakdown by Tier */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold text-zinc-100 mb-3">By Tier</h3>
            <BreakdownBar items={summary.byTier} colorMap={TIER_COLORS} />
          </GlassCard>

          {/* Breakdown by Agent */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold text-zinc-100 mb-3">By Agent</h3>
            <BreakdownBar items={summary.byAgent} colorMap={AGENT_COLORS} />
          </GlassCard>

          {/* Recent requests */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold text-zinc-100 mb-3">Recent Requests</h3>
            {data.entries.length > 0 ? (
              <RecentTable entries={data.entries} />
            ) : (
              <p className="text-xs text-zinc-500">No cost entries in the selected period.</p>
            )}
          </GlassCard>
        </div>
      )}
    </div>
  );
}
