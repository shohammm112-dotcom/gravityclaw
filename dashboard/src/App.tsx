import { Outlet } from "react-router-dom";
import { Sidebar } from "./components/layout/Sidebar";

export default function App() {
  return (
    <div className="flex h-screen bg-mesh">
      <Sidebar />
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}
