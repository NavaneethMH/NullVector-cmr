import { RiskFactor } from "@/services/api";
import { cn } from "@/lib/utils";

export function FactorBars({ factors, className }: { factors: RiskFactor[]; className?: string }) {
  if (!factors?.length) return <p className="text-xs text-muted-foreground">No factor breakdown available.</p>;
  const max = Math.max(...factors.map((f) => f.contribution ?? f.importance ?? 0), 0.0001);
  return (
    <div className={cn("space-y-2", className)}>
      {factors.map((f, i) => {
        const value = f.contribution ?? f.importance ?? 0;
        const label = f.label || f.explanation || f.feature || f.factor || `Factor ${i + 1}`;
        return (
          <div key={i}>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-300">{label}</span>
              <span className="font-mono text-muted-foreground">
                {f.value != null ? `${typeof f.value === "number" ? f.value.toFixed(2) : f.value} · ` : ""}
                {value.toFixed(3)}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-cyan-300"
                style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function EvidenceNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/[0.04] px-3 py-2 text-[11px] leading-relaxed text-cyan-100/70">
      {children}
    </div>
  );
}

export function LimitationNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.04] px-3 py-2 text-[11px] leading-relaxed text-amber-100/70">
      {children}
    </div>
  );
}

export interface UncertaintyInfo {
  method?: string;
  lower?: number;
  upper?: number;
  band_score_points?: number;
  tree_std_score_points?: number;
  n_trees?: number;
  basis?: string;
}

export function UncertaintyNote({ uncertainty }: { uncertainty?: UncertaintyInfo | null }) {
  if (!uncertainty) return null;
  const hasRange = uncertainty.lower != null && uncertainty.upper != null;
  return (
    <div className="rounded-lg border border-violet-500/20 bg-violet-500/[0.04] px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
        <span className="font-semibold uppercase tracking-wider text-violet-300">
          Uncertainty · {String(uncertainty.method || "n/a").replaceAll("_", " ")}
        </span>
        {hasRange && (
          <span className="font-mono text-violet-100/80">
            {uncertainty.lower!.toFixed(1)} – {uncertainty.upper!.toFixed(1)} / 100
          </span>
        )}
        {uncertainty.n_trees && <span className="text-muted-foreground">{uncertainty.n_trees} trees</span>}
      </div>
      {uncertainty.basis && (
        <p className="mt-1 text-[10px] leading-relaxed text-violet-100/50">{uncertainty.basis}</p>
      )}
    </div>
  );
}