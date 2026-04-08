import { useState } from "react";
import { PageHeader } from "../components/layout/PageHeader";
import { CoreMemoryTable } from "../components/memory/CoreMemoryTable";
import { FactsList } from "../components/memory/FactsList";
import { EpisodeTimeline } from "../components/memory/EpisodeTimeline";

const tabs = [
  { id: "core", label: "Core Memory" },
  { id: "facts", label: "Facts" },
  { id: "episodes", label: "Episodes" },
] as const;

type TabId = (typeof tabs)[number]["id"];

export function MemoryPage() {
  const [activeTab, setActiveTab] = useState<TabId>("core");

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <PageHeader
        title="Memory"
        description="Browse core memory, extracted facts, and conversation history."
      />

      {/* Tab bar */}
      <div className="flex gap-1 mb-6 p-1 rounded-lg bg-white/5 w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
              activeTab === tab.id
                ? "bg-indigo-500/20 text-indigo-400"
                : "text-zinc-500 hover:text-zinc-300 hover:bg-white/5"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "core" && <CoreMemoryTable />}
      {activeTab === "facts" && <FactsList />}
      {activeTab === "episodes" && <EpisodeTimeline />}
    </div>
  );
}
