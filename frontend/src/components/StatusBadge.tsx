import React from "react";

export function StatusBadge({ status }: { status: "PENDING" | "APPROVED" | "REJECTED" | "OFFLINE" }) {
  const styles: Record<string, string> = {
    PENDING: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    APPROVED: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    REJECTED: "bg-red-500/15 text-red-400 border-red-500/30",
    OFFLINE: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  };
  const label: Record<string, string> = {
    PENDING: "Pending",
    APPROVED: "Approved",
    REJECTED: "Rejected",
    OFFLINE: "Saved Offline — Will Auto-Sync",
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
        styles[status] || styles.PENDING
      }`}
    >
      {label[status] || status}
    </span>
  );
}
