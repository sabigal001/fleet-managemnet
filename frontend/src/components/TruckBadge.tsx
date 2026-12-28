import React from "react";
import { getTruckColorHex } from "@/lib/format";

export function TruckBadge({
  plateNumber,
  color,
  size = "sm",
}: {
  plateNumber: string;
  color?: string | null;
  size?: "sm" | "lg";
}) {
  const hex = getTruckColorHex(color);
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900 font-mono font-bold text-white ${
        size === "lg" ? "px-3.5 py-2 text-sm" : "px-2.5 py-1 text-xs"
      }`}
    >
      <span
        className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
        style={{ backgroundColor: hex }}
        aria-hidden="true"
      />
      <span>{plateNumber}</span>
      {color && <span className="text-slate-400 font-sans font-medium">({color})</span>}
    </span>
  );
}
