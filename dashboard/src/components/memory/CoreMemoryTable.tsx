import { useCallback } from "react";
import { GlassCard } from "../ui/GlassCard";
import { LoadingSpinner } from "../ui/LoadingSpinner";
import { useFetch } from "../../hooks/useFetch";
import { api } from "../../lib/api";

export function CoreMemoryTable() {
  const { data, loading, error } = useFetch(useCallback(() => api.coreMemory(), []));

  if (loading) return <div className="flex justify-center py-8"><LoadingSpinner /></div>;
  if (error) return <p className="text-sm text-red-400 py-4">{error}</p>;

  const entries = data?.entries || [];

  if (entries.length === 0) {
    return (
      <GlassCard className="p-6 text-center">
        <p className="text-sm text-zinc-500">No core memories saved yet. Use /setup in Telegram.</p>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10">
            <th className="text-left px-4 py-3 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Key</th>
            <th className="text-left px-4 py-3 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Value</th>
            <th className="text-left px-4 py-3 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Updated</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
              <td className="px-4 py-3 font-mono text-indigo-300 text-xs">{entry.key}</td>
              <td className="px-4 py-3 text-zinc-300">{entry.value}</td>
              <td className="px-4 py-3 text-zinc-500 text-xs">
                {new Date(entry.updated_at).toLocaleDateString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </GlassCard>
  );
}
