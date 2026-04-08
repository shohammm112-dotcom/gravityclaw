import { useState } from "react";
import { ChevronDown, ChevronRight, Plug } from "lucide-react";
import { GlassCard } from "../ui/GlassCard";
import { StatusBadge } from "../ui/StatusBadge";
import type { McpServerInfo } from "../../lib/types";

export function ServerCard({ server }: { server: McpServerInfo }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <GlassCard className="p-4">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center justify-between w-full text-left"
      >
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-indigo-500/10 flex items-center justify-center">
            <Plug size={20} className="text-indigo-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">{server.name}</h3>
            <p className="text-xs text-zinc-500">{server.toolCount} tools available</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={server.status} />
          {expanded ? (
            <ChevronDown size={16} className="text-zinc-500" />
          ) : (
            <ChevronRight size={16} className="text-zinc-500" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="mt-4 border-t border-white/5 pt-3 space-y-2">
          {server.tools.map((tool) => (
            <div key={tool.name} className="px-3 py-2 rounded-lg bg-black/20">
              <p className="text-xs font-mono text-indigo-300">{tool.name}</p>
              {tool.description && (
                <p className="text-[11px] text-zinc-500 mt-0.5 line-clamp-2">
                  {tool.description}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}
