import { useState, useEffect, useRef, useCallback } from "react";
import { PageHeader } from "../components/layout/PageHeader";
import { GlassCard } from "../components/ui/GlassCard";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { useFetch } from "../hooks/useFetch";
import { Bot, Terminal, Play, CheckCircle2, XCircle, Zap, Clock } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface SubagentStatus {
  tools: {
    opencode: { installed: boolean; path: string | null; version: string | null };
    kilocode: { installed: boolean; path: string | null; version: string | null };
  };
  activeDefault: string | null;
}

interface LogEntry {
  type: "start" | "done" | "error" | "info";
  timestamp: string;
  data: Record<string, unknown>;
}

type Tool = "auto" | "opencode" | "kilocode";

// ─── Tool Status Card ─────────────────────────────────────────────────────────

function ToolStatusCard({
  name,
  icon,
  installed,
  version,
  path,
  isDefault,
}: {
  name: string;
  icon: string;
  installed: boolean;
  version: string | null;
  path: string | null;
  isDefault: boolean;
}) {
  return (
    <GlassCard className="p-4 relative">
      {isDefault && (
        <span className="absolute top-3 right-3 text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-medium">
          Default
        </span>
      )}
      <div className="flex items-center gap-3 mb-3">
        <span className="text-2xl">{icon}</span>
        <div>
          <p className="text-sm font-semibold text-zinc-100">{name}</p>
          {installed ? (
            <div className="flex items-center gap-1 mt-0.5">
              <CheckCircle2 size={11} className="text-emerald-400" />
              <span className="text-[11px] text-emerald-400">Installed</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 mt-0.5">
              <XCircle size={11} className="text-red-400" />
              <span className="text-[11px] text-red-400">Not Found</span>
            </div>
          )}
        </div>
      </div>
      {installed && (
        <div className="space-y-1">
          {version && (
            <p className="text-[11px] text-zinc-500">
              <span className="text-zinc-600">v</span> {version}
            </p>
          )}
          {path && (
            <p className="text-[10px] text-zinc-600 font-mono truncate" title={path}>
              {path}
            </p>
          )}
        </div>
      )}
      {!installed && (
        <p className="text-[11px] text-zinc-600 font-mono">
          {name === "OpenCode"
            ? "curl -fsSL https://opencode.ai/install | bash"
            : "sudo npm install -g @kilocode/cli"}
        </p>
      )}
    </GlassCard>
  );
}

// ─── Log Panel ────────────────────────────────────────────────────────────────

function LogPanel({ logs }: { logs: LogEntry[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  if (logs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-zinc-600">
        <Terminal size={28} className="mb-2 opacity-40" />
        <p className="text-sm">No output yet — dispatch a task above</p>
      </div>
    );
  }

  return (
    <div className="font-mono text-xs space-y-1 max-h-80 overflow-y-auto pr-1">
      {logs.map((log, i) => {
        const ts = new Date(log.timestamp).toLocaleTimeString();
        if (log.type === "start") {
          return (
            <div key={i} className="text-indigo-400">
              <span className="text-zinc-600">[{ts}]</span>{" "}
              <span className="text-indigo-300">▶ Dispatching to {String(log.data.preferred_tool)}…</span>
              <br />
              <span className="text-zinc-500 pl-4">Task: {String(log.data.task).slice(0, 120)}</span>
            </div>
          );
        }
        if (log.type === "done") {
          const status = log.data.status as string;
          const isOk = status === "success";
          return (
            <div key={i} className={isOk ? "text-emerald-400" : "text-red-400"}>
              <span className="text-zinc-600">[{ts}]</span>{" "}
              {isOk ? "✅ Task completed" : `❌ Failed (exit ${log.data.exitCode ?? "?"})`}
              {" "}via <span className="text-zinc-400">{String(log.data.subagent)}</span>
              {typeof log.data.stdout === "string" && log.data.stdout && (
                <pre className="mt-1 pl-4 text-zinc-300 whitespace-pre-wrap break-all leading-relaxed max-h-48 overflow-y-auto">
                  {log.data.stdout}
                </pre>
              )}
              {typeof log.data.stderr === "string" && log.data.stderr && (
                <pre className="mt-1 pl-4 text-red-400/80 whitespace-pre-wrap break-all leading-relaxed">
                  {log.data.stderr}
                </pre>
              )}
            </div>
          );
        }
        if (log.type === "error") {
          return (
            <div key={i} className="text-red-400">
              <span className="text-zinc-600">[{ts}]</span> 💥 Error: {String(log.data.message)}
            </div>
          );
        }
        return (
          <div key={i} className="text-zinc-500">
            <span className="text-zinc-600">[{ts}]</span> {JSON.stringify(log.data)}
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}

// ─── Quick Task Presets ───────────────────────────────────────────────────────

const PRESETS = [
  { label: "Fix TypeScript errors", task: "Check for and fix all TypeScript compilation errors in the src/ directory" },
  { label: "Write tests", task: "Write unit tests for the tools in src/tools/ directory" },
  { label: "Audit security", task: "Audit the codebase for potential security issues and report findings" },
  { label: "Refactor agent loop", task: "Review and refactor src/agent.ts for clarity and performance" },
];

// ─── Main Page ────────────────────────────────────────────────────────────────

export function SubagentPage() {
  const [task, setTask] = useState("");
  const [tool, setTool] = useState<Tool>("auto");
  const [directory, setDirectory] = useState("/home/ai/ai-lab/projects/gravityclaw");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number | null>(null);

  const { data: status, loading: statusLoading } = useFetch<SubagentStatus>(
    useCallback(() => fetch("/api/subagent/status").then((r) => r.json()), [])
  );

  function addLog(type: LogEntry["type"], data: Record<string, unknown>) {
    setLogs((prev) => [...prev, { type, timestamp: new Date().toISOString(), data }]);
  }

  async function dispatch() {
    if (!task.trim() || running) return;
    setRunning(true);
    setElapsedMs(null);
    startTimeRef.current = Date.now();

    timerRef.current = setInterval(() => {
      if (startTimeRef.current) {
        setElapsedMs(Date.now() - startTimeRef.current);
      }
    }, 100);

    addLog("info", { message: `Starting ${tool === "auto" ? "auto-selected" : tool} subagent…` });

    try {
      const res = await fetch("/api/subagent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, preferred_tool: tool, directory }),
      });

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              // handled below when we get data
            } else if (line.startsWith("data: ")) {
              try {
                const raw = JSON.parse(line.slice(6));
                // figure out the event type from previous line
                const prevLine = lines[lines.indexOf(line) - 1] ?? "";
                const eventType = prevLine.startsWith("event: ")
                  ? (prevLine.slice(7) as LogEntry["type"])
                  : "info";
                addLog(eventType, raw);
              } catch {
                // ignore malformed
              }
            }
          }
        }
      }
    } catch (err) {
      addLog("error", { message: err instanceof Error ? err.message : String(err) });
    } finally {
      setRunning(false);
      if (timerRef.current) clearInterval(timerRef.current);
      if (startTimeRef.current) setElapsedMs(Date.now() - startTimeRef.current);
    }
  }

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <PageHeader
        title="CLI Subagents"
        description="Dispatch coding tasks to opencode or kilocode — local AI agents that work in your codebase."
      />

      {/* Tool Status */}
      {statusLoading ? (
        <div className="flex py-8"><LoadingSpinner /></div>
      ) : status ? (
        <div className="grid gap-4 sm:grid-cols-2 max-w-xl mb-6">
          <ToolStatusCard
            name="OpenCode"
            icon="🤖"
            installed={status.tools.opencode.installed}
            version={status.tools.opencode.version}
            path={status.tools.opencode.path}
            isDefault={status.activeDefault === "opencode"}
          />
          <ToolStatusCard
            name="Kilocode"
            icon="⚡"
            installed={status.tools.kilocode.installed}
            version={status.tools.kilocode.version}
            path={status.tools.kilocode.path}
            isDefault={status.activeDefault === "kilocode"}
          />
        </div>
      ) : null}

      {/* Task Dispatcher */}
      <GlassCard className="p-5 max-w-3xl mb-4">
        <div className="flex items-center gap-2 mb-4">
          <Bot size={16} className="text-indigo-400" />
          <h2 className="text-sm font-semibold text-zinc-200">Dispatch Task</h2>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap gap-2 mb-4">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => setTask(p.task)}
              className="text-[11px] px-2.5 py-1 rounded-md bg-zinc-800/50 border border-zinc-700/50 text-zinc-400 hover:text-zinc-200 hover:border-indigo-500/50 transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>

        <textarea
          id="subagent-task-input"
          value={task}
          onChange={(e) => setTask(e.target.value)}
          placeholder="Describe the coding task in detail…&#10;e.g. 'Refactor src/agent.ts to extract the tool execution loop into a separate function'"
          rows={4}
          className="w-full bg-zinc-900/60 border border-zinc-700/50 rounded-lg px-3 py-2.5 text-sm text-zinc-200 placeholder-zinc-600 resize-none focus:outline-none focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/20 mb-3"
        />

        <div className="flex items-center gap-3 flex-wrap">
          {/* Tool selector */}
          <select
            id="subagent-tool-select"
            value={tool}
            onChange={(e) => setTool(e.target.value as Tool)}
            className="text-sm bg-zinc-800/60 border border-zinc-700/50 rounded-lg px-3 py-2 text-zinc-300 focus:outline-none focus:border-indigo-500/50"
          >
            <option value="auto">🔄 Auto-select</option>
            <option value="opencode">🤖 OpenCode</option>
            <option value="kilocode">⚡ Kilocode</option>
          </select>

          {/* Directory */}
          <input
            id="subagent-directory-input"
            type="text"
            value={directory}
            onChange={(e) => setDirectory(e.target.value)}
            placeholder="/path/to/project"
            className="flex-1 min-w-0 text-xs bg-zinc-800/60 border border-zinc-700/50 rounded-lg px-3 py-2 text-zinc-400 font-mono focus:outline-none focus:border-indigo-500/50"
          />

          {/* Dispatch button */}
          <button
            id="subagent-dispatch-btn"
            onClick={dispatch}
            disabled={!task.trim() || running}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium text-white transition-colors"
          >
            {running ? (
              <>
                <LoadingSpinner size="sm" />
                Running…
              </>
            ) : (
              <>
                <Play size={14} />
                Dispatch
              </>
            )}
          </button>

          {/* Timer */}
          {running && elapsedMs !== null && (
            <div className="flex items-center gap-1 text-xs text-zinc-500">
              <Clock size={11} />
              {(elapsedMs / 1000).toFixed(1)}s
            </div>
          )}
          {!running && elapsedMs !== null && (
            <div className="flex items-center gap-1 text-xs text-emerald-500">
              <Zap size={11} />
              Done in {(elapsedMs / 1000).toFixed(1)}s
            </div>
          )}
        </div>
      </GlassCard>

      {/* Output Terminal */}
      <GlassCard className="p-5 max-w-3xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Terminal size={16} className="text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-200">Output</h2>
            {logs.length > 0 && (
              <span className="text-[11px] text-zinc-600">{logs.length} events</span>
            )}
          </div>
          {logs.length > 0 && (
            <button
              onClick={() => setLogs([])}
              className="text-[11px] text-zinc-600 hover:text-zinc-400 transition-colors"
            >
              Clear
            </button>
          )}
        </div>
        <div className="bg-zinc-950/60 rounded-lg p-4 border border-zinc-800/50">
          <LogPanel logs={logs} />
        </div>
      </GlassCard>
    </div>
  );
}
