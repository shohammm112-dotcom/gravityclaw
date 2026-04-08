import { useState, useCallback } from "react";
import { User, Bot, ChevronDown, ChevronRight } from "lucide-react";
import { GlassCard } from "../ui/GlassCard";
import { LoadingSpinner } from "../ui/LoadingSpinner";
import { useFetch } from "../../hooks/useFetch";
import { api } from "../../lib/api";
import type { Episode } from "../../lib/types";

function EpisodeItem({ episode }: { episode: Episode }) {
  const [expanded, setExpanded] = useState(false);
  const isUser = episode.role === "user";
  const preview = episode.content.slice(0, 120);
  const hasMore = episode.content.length > 120;

  return (
    <button
      onClick={() => hasMore && setExpanded(!expanded)}
      className="flex items-start gap-3 w-full text-left px-4 py-3 hover:bg-white/5 transition-colors rounded-lg"
    >
      <div className={`h-6 w-6 shrink-0 rounded-md flex items-center justify-center mt-0.5 ${
        isUser ? "bg-zinc-700" : "bg-indigo-500/20"
      }`}>
        {isUser ? <User size={12} className="text-zinc-400" /> : <Bot size={12} className="text-indigo-400" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium text-zinc-500 uppercase">{episode.role}</span>
          <span className="text-[10px] text-zinc-600">
            {new Date(episode.created_at).toLocaleString()}
          </span>
        </div>
        <p className="text-sm text-zinc-400 mt-0.5 whitespace-pre-wrap break-words">
          {expanded ? episode.content : preview}
          {hasMore && !expanded && "..."}
        </p>
      </div>
      {hasMore && (
        <span className="text-zinc-600 mt-1">
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
      )}
    </button>
  );
}

export function EpisodeTimeline() {
  const { data, loading, error } = useFetch(useCallback(() => api.history(100), []));

  if (loading) return <div className="flex justify-center py-8"><LoadingSpinner /></div>;
  if (error) return <p className="text-sm text-red-400 py-4">{error}</p>;

  const episodes = data?.episodes || [];

  if (episodes.length === 0) {
    return (
      <GlassCard className="p-6 text-center">
        <p className="text-sm text-zinc-500">No conversation history yet.</p>
      </GlassCard>
    );
  }

  // Group by session
  const grouped = episodes.reduce<Record<string, Episode[]>>((acc, ep) => {
    (acc[ep.session_id] = acc[ep.session_id] || []).push(ep);
    return acc;
  }, {});

  return (
    <div className="space-y-3">
      {Object.entries(grouped).map(([sessionId, eps]) => (
        <GlassCard key={sessionId} className="overflow-hidden">
          <div className="px-4 py-2 border-b border-white/5">
            <span className="text-[10px] font-mono text-zinc-600">Session {sessionId.slice(0, 8)}</span>
            <span className="text-[10px] text-zinc-600 ml-2">({eps.length} messages)</span>
          </div>
          <div className="divide-y divide-white/5">
            {eps.map((ep) => <EpisodeItem key={ep.id} episode={ep} />)}
          </div>
        </GlassCard>
      ))}
    </div>
  );
}
