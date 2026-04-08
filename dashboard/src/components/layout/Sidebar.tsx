import { NavLink } from "react-router-dom";
import { MessageSquare, Plug, Brain, Settings, Activity, Bot, DollarSign, CheckCircle, Terminal } from "lucide-react";
import { useEffect, useState } from "react";

const navItems = [
  { to: "/", icon: MessageSquare, label: "Chat" },
  { to: "/agents", icon: Bot, label: "Agents" },
  { to: "/costs", icon: DollarSign, label: "Costs" },
  { to: "/tasks", icon: CheckCircle, label: "Tasks" },
  { to: "/mcp", icon: Plug, label: "MCP Servers" },
  { to: "/memory", icon: Brain, label: "Memory" },
  { to: "/subagent", icon: Terminal, label: "Subagents" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

export function Sidebar() {
  const [apiOk, setApiOk] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.ok && setApiOk(true))
      .catch(() => setApiOk(false));
    const interval = setInterval(() => {
      fetch("/api/health")
        .then((r) => setApiOk(r.ok))
        .catch(() => setApiOk(false));
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <aside className="w-60 shrink-0 border-r border-white/10 bg-zinc-950/80 backdrop-blur-sm flex flex-col">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-white/5">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-indigo-500/20 flex items-center justify-center">
            <span className="text-indigo-400 text-lg font-bold">G</span>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Gravity Claw</h2>
            <p className="text-[10px] text-zinc-500 uppercase tracking-wider">Dashboard</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                isActive
                  ? "bg-indigo-500/15 text-indigo-400 border-l-2 border-indigo-500 -ml-[1px]"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Status */}
      <div className="px-4 py-3 border-t border-white/5">
        <div className="flex items-center gap-2 text-xs">
          <Activity size={12} className={apiOk ? "text-emerald-400" : "text-zinc-600"} />
          <span className={apiOk ? "text-zinc-400" : "text-zinc-600"}>
            {apiOk === null ? "Connecting..." : apiOk ? "API Connected" : "API Offline"}
          </span>
        </div>
      </div>
    </aside>
  );
}
