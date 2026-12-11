import { ReactNode } from "react";
import { cn, riskColor } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  sub,
  icon,
  accent = "emerald",
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  accent?: "emerald" | "cyan" | "orange" | "rose" | "violet";
  className?: string;
}) {
  const accents = {
    emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    cyan: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
    orange: "text-orange-400 bg-orange-500/10 border-orange-500/20",
    rose: "text-rose-400 bg-rose-500/10 border-rose-500/20",
    violet: "text-violet-400 bg-violet-500/10 border-violet-500/20",
  };
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-xl border border-white/[0.06] bg-card/70 p-5 shadow-panel transition-colors hover:border-white/[0.1]",
        className,
      )}
    >
      <div className="flex items-start justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
        {icon && <div className={cn("rounded-md border p-1.5", accents[accent])}>{icon}</div>}
      </div>
      <div className="metric-value mt-2 text-foreground">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

export function ConfidenceBar({ value, label = "Confidence" }: { value?: number | null; label?: string }) {
  const pct = value == null ? 0 : Math.round(value * 100);
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>{label}</span>
        <span className="font-mono text-foreground">{value == null ? "—" : `${pct}%`}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function ScoreRing({ score, size = 96, level }: { score: number; size?: number; level?: string | null }) {
  const radius = (size - 10) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(100, Math.max(0, score)) / 100;
  // Prefer the backend risk level so the ring never contradicts the badge.
  const color = level
    ? riskColor(level)
    : score >= 75
      ? "#f43f5e"
      : score >= 55
        ? "#fb923c"
        : score >= 30
          ? "#facc15"
          : "#34d399";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={7} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          style={{ transition: "stroke-dashoffset 0.8s ease", filter: `drop-shadow(0 0 6px ${color}55)` }}
        />
      </svg>
      <div className="absolute text-center">
        <p className="font-display text-xl font-semibold">{score.toFixed(0)}</p>
        <p className="text-[9px] uppercase tracking-widest text-muted-foreground">/ 100</p>
      </div>
    </div>
  );
}