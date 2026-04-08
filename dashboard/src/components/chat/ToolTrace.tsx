import { useState } from "react";
import { Zap, Wrench, CheckCircle, AlertCircle, ChevronDown, ChevronRight, Route } from "lucide-react";
import type { AgentStreamEvent } from "../../lib/types";
import { LoadingSpinner } from "../ui/LoadingSpinner";

function TraceItem({ event }: { event: AgentStreamEvent }) {
  const [expanded, setExpanded] = useState(false);

  const icons: Record<string, React.ReactNode> = {
    routing: <Route size={14} className="text-blue-400" />,
    thinking: <LoadingSpinner size="sm" />,
    tool_call: <Wrench size={14} className="text-amber-400" />,
    tool_result: <CheckCircle size={14} className="text-emerald-400" />,
    content_chunk: <Zap size={14} className="text-indigo-400" />,
    done: <CheckCircle size={14} className="text-emerald-400" />,
    error: <AlertCircle size={14} className="text-red-400" />,
  };

  const labels: Record<string, string> = {
    routing: `Routing to ${event.data.provider}`,
    thinking: `Iteration ${event.data.iteration}/${event.data.maxIterations}`,
    tool_call: `Calling ${event.data.name}`,
    tool_result: `Result from ${event.data.name}`,
    content_chunk: "Response ready",
    done: `Done (${event.data.provider})`,
    error: `Error: ${event.data.message}`,
  };

  const hasDetail =
    event.type === "tool_call" || event.type === "tool_result" || event.type === "content_chunk";

  const detailContent =
    event.type === "tool_call"
      ? JSON.stringify(event.data.arguments, null, 2)
      : event.type === "tool_result"
        ? String(event.data.result)
        : event.type === "content_chunk"
          ? String(event.data.content).slice(0, 300)
          : "";

  return (
    <div className="group">
      <button
        onClick={() => hasDetail && setExpanded(!expanded)}
        className={`flex items-center gap-2 w-full text-left px-2 py-1.5 rounded text-xs transition-colors ${
          hasDetail ? "hover:bg-white/5 cursor-pointer" : "cursor-default"
        }`}
      >
        <span className="shrink-0">{icons[event.type] || <Zap size={14} />}</span>
        <span className="text-zinc-400 truncate flex-1">
          {labels[event.type] || event.type}
        </span>
        {hasDetail && (
          <span className="text-zinc-600">
            {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </span>
        )}
        <span className="text-[10px] text-zinc-600 shrink-0">
          {new Date(event.timestamp).toLocaleTimeString()}
        </span>
      </button>
      {expanded && detailContent && (
        <pre className="ml-6 mt-1 mb-2 p-2 rounded bg-black/40 text-[11px] text-zinc-500 overflow-x-auto max-h-40 overflow-y-auto whitespace-pre-wrap break-all">
          {detailContent}
        </pre>
      )}
    </div>
  );
}

export function ToolTrace({ events }: { events: AgentStreamEvent[] }) {
  return (
    <div className="border-l border-white/10 w-80 shrink-0 flex flex-col bg-zinc-950/50">
      <div className="px-4 py-3 border-b border-white/10">
        <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
          Agent Trace
        </h3>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {events.length === 0 ? (
          <p className="text-xs text-zinc-600 px-2 py-4 text-center">
            Send a message to see the agent trace
          </p>
        ) : (
          events.map((ev, i) => <TraceItem key={i} event={ev} />)
        )}
      </div>
    </div>
  );
}
