import { useCallback } from "react";
import { PageHeader } from "../components/layout/PageHeader";
import { ServerCard } from "../components/mcp/ServerCard";
import { ConfigViewer } from "../components/mcp/ConfigViewer";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { useFetch } from "../hooks/useFetch";
import { api } from "../lib/api";

export function McpPage() {
  const { data, loading, error } = useFetch(useCallback(() => api.mcps(), []));

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <PageHeader
        title="MCP Servers"
        description="Connected Model Context Protocol servers and their available tools."
      />

      {loading && (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {data && (
        <div className="space-y-6">
          {data.servers.length === 0 ? (
            <div className="glass p-8 text-center">
              <p className="text-sm text-zinc-500">
                No MCP servers connected. Add servers to your mcp.json configuration.
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {data.servers.map((server) => (
                <ServerCard key={server.name} server={server} />
              ))}
            </div>
          )}

          <ConfigViewer config={data.config} />
        </div>
      )}
    </div>
  );
}
