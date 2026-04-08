import { useCallback } from "react";
import { PageHeader } from "../components/layout/PageHeader";
import { GlassCard } from "../components/ui/GlassCard";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { useFetch } from "../hooks/useFetch";
import { api } from "../lib/api";
import { CheckCircle, ExternalLink } from "lucide-react";
import type { TaskCompletion } from "../lib/types";

const PROOF_COLORS: Record<string, string> = {
  url: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  pr: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  screenshot: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  log: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  text: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
};

function isClickableLink(value: string): boolean {
  return value.startsWith("http://") || value.startsWith("https://");
}

function groupByDate(tasks: TaskCompletion[]): Record<string, TaskCompletion[]> {
  const groups: Record<string, TaskCompletion[]> = {};
  for (const task of tasks) {
    const date = new Date(task.completed_at).toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    if (!groups[date]) groups[date] = [];
    groups[date].push(task);
  }
  return groups;
}

export function TasksPage() {
  const { data, loading, error } = useFetch(useCallback(() => api.tasks(), []));

  const grouped = data ? groupByDate(data.tasks) : {};

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <PageHeader
        title="Task Verifications"
        description="Completed tasks with proof of completion."
      />

      {loading && (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {data && data.tasks.length === 0 && (
        <GlassCard className="p-8 text-center">
          <CheckCircle size={32} className="text-zinc-600 mx-auto mb-2" />
          <p className="text-sm text-zinc-500">No verified tasks yet.</p>
        </GlassCard>
      )}

      {data && data.tasks.length > 0 && (
        <div className="space-y-6 max-w-3xl">
          {Object.entries(grouped).map(([date, tasks]) => (
            <div key={date}>
              <h3 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-3">{date}</h3>
              <div className="space-y-2">
                {tasks.map((task) => {
                  const proofClass = PROOF_COLORS[task.proof_type] || PROOF_COLORS.text;
                  return (
                    <GlassCard key={task.id} className="p-4">
                      <div className="flex items-start gap-3">
                        <CheckCircle size={16} className="text-emerald-400 mt-0.5 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-zinc-200">{task.task_description}</p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium border ${proofClass}`}>
                              {task.proof_type}
                            </span>
                            {isClickableLink(task.proof_value) ? (
                              <a
                                href={task.proof_value}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 truncate max-w-[300px]"
                              >
                                {task.proof_value}
                                <ExternalLink size={10} />
                              </a>
                            ) : (
                              <span className="text-xs text-zinc-500 truncate max-w-[300px]">{task.proof_value}</span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-600 mt-1">
                            {new Date(task.completed_at).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                    </GlassCard>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
