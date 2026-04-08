export function StatusBadge({
  status,
  label,
}: {
  status: "connected" | "disconnected" | "active" | "inactive";
  label?: string;
}) {
  const isGood = status === "connected" || status === "active";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
      <span
        className={`h-2 w-2 rounded-full ${
          isGood ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.5)]" : "bg-zinc-500"
        }`}
      />
      {label || status}
    </span>
  );
}
