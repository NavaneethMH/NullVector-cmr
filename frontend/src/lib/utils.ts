import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value >= 1_00_00_000) return `₹${(value / 1_00_00_000).toFixed(2)} Cr`;
  if (value >= 1_00_000) return `₹${(value / 1_00_000).toFixed(2)} L`;
  return `₹${value.toLocaleString("en-IN")}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function riskColor(level: string | null | undefined): string {
  switch ((level || "").toLowerCase()) {
    case "critical":
      return "#f43f5e";
    case "high":
      return "#fb923c";
    case "medium":
      return "#facc15";
    case "low":
      return "#34d399";
    default:
      return "#64748b";
  }
}

export const MODULE_LABELS: Record<string, string> = {
  methane: "MethaneMap",
  aqua: "AquaTrace",
  mine: "MineRegen",
};

export const MODULE_ACCENTS: Record<string, string> = {
  methane: "#fb923c",
  aqua: "#22d3ee",
  mine: "#34d399",
};