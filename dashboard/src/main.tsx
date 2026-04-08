import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "./App";
import { ChatPage } from "./pages/ChatPage";
import { McpPage } from "./pages/McpPage";
import { MemoryPage } from "./pages/MemoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { AgentsPage } from "./pages/AgentsPage";
import { CostsPage } from "./pages/CostsPage";
import { TasksPage } from "./pages/TasksPage";
import { SubagentPage } from "./pages/SubagentPage";
import "./index.css";

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    children: [
      { index: true, element: <ChatPage /> },
      { path: "agents", element: <AgentsPage /> },
      { path: "costs", element: <CostsPage /> },
      { path: "tasks", element: <TasksPage /> },
      { path: "mcp", element: <McpPage /> },
      { path: "memory", element: <MemoryPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: "subagent", element: <SubagentPage /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
