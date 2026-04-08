import { useCallback } from "react";
import { GlassCard } from "../ui/GlassCard";
import { LoadingSpinner } from "../ui/LoadingSpinner";
import { useFetch } from "../../hooks/useFetch";
import { api } from "../../lib/api";

const categoryColors: Record<string, string> = {
  preference: "bg-purple-500/20 text-purple-300",
  biographical: "bg-blue-500/20 text-blue-300",
  goal: "bg-emerald-500/20 text-emerald-300",
  project: "bg-amber-500/20 text-amber-300",
  technical: "bg-cyan-500/20 text-cyan-300",
};

export function FactsList() {
  const { data, loading, error } = useFetch(useCallback(() => api.facts(), []));

  if (loading) return <div className="flex justify-center py-8"><LoadingSpinner /></div>;
  if (error) return <p className="text-sm text-red-400 py-4">{error}</p>;

  const facts = data?.facts || [];

  if (facts.length === 0) {
    return (
      <GlassCard className="p-6 text-center">
        <p className="text-sm text-zinc-500">No facts extracted yet. Chat with the bot to build memory.</p>
      </GlassCard>
    );
  }

  return (
    <div className="space-y-2">
      {facts.map((fact) => (
        <GlassCard key={fact.id} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-zinc-300 flex-1">{fact.content}</p>
            <div className="flex items-center gap-2 shrink-0">
              {fact.category && (
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                  categoryColors[fact.category] || "bg-zinc-700/50 text-zinc-400"
                }`}>
                  {fact.category}
                </span>
              )}
              <span className="text-[10px] text-zinc-600">
                {Math.round(fact.confidence * 100)}%
              </span>
            </div>
          </div>
          <p className="text-[10px] text-zinc-600 mt-2">
            {new Date(fact.created_at).toLocaleDateString()}
          </p>
        </GlassCard>
      ))}
    </div>
  );
}
