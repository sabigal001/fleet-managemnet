export function formatNaira(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "₦0";
  return `₦${num.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
}

export const TRUCK_COLORS = [
  { name: "Red", hex: "#EF4444" },
  { name: "Blue", hex: "#3B82F6" },
  { name: "Yellow", hex: "#F59E0B" },
  { name: "Green", hex: "#10B981" },
  { name: "White", hex: "#F8FAFC" },
  { name: "Black", hex: "#1E293B" },
] as const;

export function getTruckColorHex(color?: string | null): string {
  const found = TRUCK_COLORS.find((c) => c.name.toLowerCase() === (color || "").toLowerCase());
  return found ? found.hex : "#64748B";
}
