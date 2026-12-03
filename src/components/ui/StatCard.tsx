import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const s = status.toLowerCase();
  const tone =
    ["active", "approved", "verified", "paid", "resolved", "success"].includes(s)
      ? "bg-green-100 text-green-700"
      : ["pending", "processing", "in_progress", "waiting_user", "draft"].includes(s)
        ? "bg-amber-100 text-amber-700"
        : ["rejected", "disabled", "suspended", "reversed", "failed", "urgent"].includes(s)
          ? "bg-red-100 text-red-700"
          : s === "archived" || s === "closed"
            ? "bg-slate-100 text-slate-600"
            : "bg-blue-100 text-blue-700";
  return (
    <span className={cn("inline-flex px-2 py-1 rounded-md text-xs font-semibold capitalize", tone, className)}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-text-secondary">{label}</div>
          <div className="text-2xl font-bold mt-2">{value}</div>
          {hint && <div className="text-xs text-text-secondary mt-1">{hint}</div>}
        </div>
        {icon && <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">{icon}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ title, message }: { title: string; message?: string }) {
  return (
    <div className="text-center py-16 px-4">
      <div className="text-base font-semibold">{title}</div>
      {message && <div className="text-sm text-text-secondary mt-1">{message}</div>}
    </div>
  );
}
