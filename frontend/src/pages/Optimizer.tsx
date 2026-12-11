import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CircleDollarSign,
  Gauge,
  Layers,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { api, OptimizeResult } from "@/services/api";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/PageHeader";
import { MetricCard } from "@/components/Metrics";
import { BudgetCurve } from "@/components/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RiskBadge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { formatCurrency, MODULE_ACCENTS, MODULE_LABELS } from "@/lib/utils";

const MIN_BUDGET = 100_000;
const MAX_BUDGET = 20_000_000;
const DEFAULT_BUDGET = 5_000_000;

export default function Optimizer() {
  const { toast } = useToast();
  const [budget, setBudget] = useState(DEFAULT_BUDGET);
  const [module, setModule] = useState("");
  const [minFeasibility, setMinFeasibility] = useState(0);
  const [result, setResult] = useState<OptimizeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<number | undefined>(undefined);

  const curve = useApi(() => api.budgetCurve(), []);

  // What-if state
  const [wMethane, setWMethane] = useState(1);
  const [wAqua, setWAqua] = useState(1);
  const [wMine, setWMine] = useState(1);
  const [efficiency, setEfficiency] = useState(0);
  const [whatIf, setWhatIf] = useState<Record<string, never> | null>(null);
  const [whatIfLoading, setWhatIfLoading] = useState(false);

  const run = useCallback(
    async (b: number, m: string, f: number) => {
      setLoading(true);
      try {
        const res = await api.optimize({ budget: b, module: m || undefined, min_feasibility: f });
        setResult(res);
      } catch (e) {
        toast("error", "Optimisation failed", e instanceof Error ? e.message : undefined);
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => void run(budget, module, minFeasibility), 350);
    return () => window.clearTimeout(debounceRef.current);
  }, [budget, module, minFeasibility, run]);

  const runWhatIf = async () => {
    setWhatIfLoading(true);
    try {
      const res = await api.whatIf({
        budget,
        methane_weight: wMethane,
        aqua_weight: wAqua,
        mine_weight: wMine,
        intervention_efficiency_delta: efficiency,
      });
      setWhatIf(res as never);
    } catch (e) {
      toast("error", "Scenario simulation failed", e instanceof Error ? e.message : undefined);
    } finally {
      setWhatIfLoading(false);
    }
  };

  const scenario = whatIf as unknown as {
    baseline?: { expected_benefit_score: number; total_cost: number; selected_count: number; module_breakdown: Record<string, number> };
    scenario?: { expected_benefit_score: number; total_cost: number; selected_count: number; module_breakdown: Record<string, number> };
    delta_benefit?: number;
    delta_cost?: number;
  } | null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Resource Allocation Engine"
        title="Intervention Optimizer"
        description="OR-Tools maximises expected environmental benefit across all proposed interventions under a budget constraint. Drag the budget to watch the plan reorganise."
        actions={
          <Button size="sm" variant="outline" onClick={() => void run(budget, module, minFeasibility)} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Re-solve
          </Button>
        }
      />

      <div className="grid gap-3 xl:grid-cols-3">
        {/* Control panel */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-emerald-400" /> Scenario Controls</CardTitle>
            <CardDescription>Budget constraint feeds the MILP solver in real time.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Available budget</span>
                <span className="font-mono text-sm text-emerald-300">{formatCurrency(budget)}</span>
              </div>
              <input
                type="range"
                min={MIN_BUDGET}
                max={MAX_BUDGET}
                step={100_000}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="mt-2"
              />
              <div className="mt-1 flex justify-between text-[9px] text-muted-foreground">
                <span>{formatCurrency(MIN_BUDGET)}</span>
                <span>{formatCurrency(MAX_BUDGET)}</span>
              </div>
            </div>

            <div>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Module scope</span>
              <Select className="mt-1" value={module} onChange={(e) => setModule(e.target.value)}>
                <option value="">All modules</option>
                <option value="methane">MethaneMap</option>
                <option value="aqua">AquaTrace</option>
                <option value="mine">MineRegen</option>
              </Select>
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Min. feasibility</span>
                <span className="font-mono text-xs text-cyan-300">{(minFeasibility * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.9}
                step={0.05}
                value={minFeasibility}
                onChange={(e) => setMinFeasibility(Number(e.target.value))}
                className="mt-2"
              />
            </div>

            <div className="rounded-lg border border-white/[0.05] bg-black/20 p-2.5 text-[10px] leading-relaxed text-muted-foreground">
              Objective: maximise Σ (benefit × feasibility/urgency weighting) subject to Σ cost ≤ budget.
              Solved by OR-Tools SCIP/CBC.
            </div>
          </CardContent>
        </Card>

        {/* Results */}
        <div className="space-y-3 xl:col-span-2">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard label="Budget" value={formatCurrency(result?.budget ?? budget)} icon={<Wallet className="h-4 w-4" />} accent="cyan" />
            <MetricCard label="Allocated" value={formatCurrency(result?.total_cost ?? 0)} sub={loading ? "solving…" : `Remaining ${formatCurrency(result?.remaining_budget ?? 0)}`} icon={<CircleDollarSign className="h-4 w-4" />} accent="emerald" />
            <MetricCard label="Expected benefit" value={(result?.expected_benefit_score ?? 0).toFixed(0)} sub="Estimated score, not verified impact" icon={<TrendingUp className="h-4 w-4" />} accent="violet" />
            <MetricCard label="Selected" value={result?.selected.length ?? 0} sub={`of ${(result?.selected.length ?? 0) + (result?.unselected.length ?? 0)} candidates`} icon={<Target className="h-4 w-4" />} accent="orange" />
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Optimised Intervention Plan</CardTitle>
                <CardDescription>{result?.explanation || "Adjust budget to generate a plan."}</CardDescription>
              </div>
              <span className="rounded border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cyan-300">
                {result?.solver_status || "idle"}
              </span>
            </CardHeader>
            <CardContent className="max-h-[380px] space-y-1.5 overflow-y-auto">
              {loading && !result && <Skeleton className="h-40" />}
              {!loading && result && result.selected.length === 0 && (
                <EmptyState title="No interventions fit" description="Increase the budget or lower the feasibility threshold." />
              )}
              {result?.selected.map((s, idx) => (
                <div key={s.intervention_id} className="flex items-center gap-3 rounded-lg border border-emerald-500/[0.12] bg-emerald-500/[0.03] px-3 py-2">
                  <span className="w-5 font-mono text-[10px] text-emerald-400">{String(idx + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{s.intervention_type}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {s.site_name} · <span style={{ color: MODULE_ACCENTS[s.module] }}>{MODULE_LABELS[s.module]}</span>
                    </p>
                  </div>
                  <div className="hidden text-right sm:block">
                    <p className="font-mono text-[10px] text-cyan-300">benefit {s.benefit_score.toFixed(1)}</p>
                    <p className="text-[9px] text-muted-foreground">feas {(s.feasibility * 100).toFixed(0)}% · urg {(s.urgency * 100).toFixed(0)}%</p>
                  </div>
                  <span className="font-mono text-xs text-foreground">{formatCurrency(s.cost)}</span>
                </div>
              ))}
              {result && result.unselected.length > 0 && (
                <details className="pt-2">
                  <summary className="cursor-pointer text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground">
                    Deferred interventions ({result.unselected.length})
                  </summary>
                  <div className="mt-1.5 space-y-1">
                    {result.unselected.slice(0, 10).map((s) => (
                      <div key={s.intervention_id} className="flex items-center gap-3 rounded px-3 py-1 text-[11px] text-muted-foreground">
                        <span className="w-5 font-mono text-[9px]">··</span>
                        <span className="min-w-0 flex-1 truncate">{s.intervention_type} · {s.site_name}</span>
                        <span className="font-mono text-[10px]">{formatCurrency(s.cost)}</span>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Tabs defaultValue="curve">
        <TabsList>
          <TabsTrigger value="curve"><Gauge className="mr-1 h-3 w-3" /> Budget–Benefit Curve</TabsTrigger>
          <TabsTrigger value="whatif"><Layers className="mr-1 h-3 w-3" /> What-if Simulator</TabsTrigger>
        </TabsList>

        <TabsContent value="curve">
          <Card>
            <CardHeader>
              <CardTitle>Marginal Return on Budget</CardTitle>
              <CardDescription>Expected benefit across increasing budgets, computed by re-solving the knapsack at each point.</CardDescription>
            </CardHeader>
            <CardContent>
              {curve.loading ? (
                <Skeleton className="h-[220px]" />
              ) : curve.error ? (
                <ErrorState message={curve.error} onRetry={curve.reload} />
              ) : (
                <BudgetCurve data={(curve.data as unknown as Array<{ budget: number; benefit: number }>) || []} />
              )}
              <p className="mt-2 text-[10px] text-muted-foreground">
                Diminishing returns appear where high-value interventions are exhausted. Benefit is an estimated planning score.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="whatif">
          <div className="grid gap-3 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Scenario Parameters</CardTitle>
                <CardDescription>Re-weight module benefits or simulate efficiency gains.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  { label: "Methane weight", value: wMethane, set: setWMethane, color: "accent-orange-400" },
                  { label: "Water weight", value: wAqua, set: setWAqua, color: "accent-cyan-400" },
                  { label: "Mine weight", value: wMine, set: setWMine, color: "accent-emerald-400" },
                ].map((s) => (
                  <div key={s.label}>
                    <div className="flex justify-between text-[10px] uppercase tracking-wider text-muted-foreground">
                      <span>{s.label}</span>
                      <span className="font-mono text-foreground">{s.value.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range" min={0} max={2} step={0.05} value={s.value}
                      onChange={(e) => s.set(Number(e.target.value))} className="mt-1.5"
                    />
                  </div>
                ))}
                <div>
                  <div className="flex justify-between text-[10px] uppercase tracking-wider text-muted-foreground">
                    <span>Intervention efficiency Δ</span>
                    <span className="font-mono text-foreground">{(efficiency * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    type="range" min={-0.5} max={0.5} step={0.05} value={efficiency}
                    onChange={(e) => setEfficiency(Number(e.target.value))} className="mt-1.5"
                  />
                </div>
                <Button className="w-full" size="sm" onClick={() => void runWhatIf()} disabled={whatIfLoading}>
                  {whatIfLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  Simulate scenario
                </Button>
                <p className="text-[10px] leading-relaxed text-muted-foreground">
                  Simulations are planning scenarios, not forecasts of measured environmental outcomes.
                </p>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Before / After Comparison</CardTitle>
                <CardDescription>Baseline optimisation vs adjusted scenario at the current budget.</CardDescription>
              </CardHeader>
              <CardContent>
                {!scenario ? (
                  <EmptyState title="No scenario simulated yet" description="Adjust the parameters and run the simulation." />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      { label: "Baseline", data: scenario.baseline, tone: "border-white/[0.06]" },
                      { label: "Scenario", data: scenario.scenario, tone: "border-cyan-500/25" },
                    ].map(({ label, data, tone }) => (
                      <div key={label} className={`rounded-lg border ${tone} bg-white/[0.015] p-3`}>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
                        <div className="mt-2 space-y-1.5">
                          <div className="flex justify-between text-xs"><span className="text-muted-foreground">Expected benefit</span><span className="font-mono text-cyan-300">{data?.expected_benefit_score.toFixed(1)}</span></div>
                          <div className="flex justify-between text-xs"><span className="text-muted-foreground">Total cost</span><span className="font-mono">{formatCurrency(data?.total_cost)}</span></div>
                          <div className="flex justify-between text-xs"><span className="text-muted-foreground">Interventions</span><span className="font-mono">{data?.selected_count}</span></div>
                          {Object.entries(data?.module_breakdown || {}).map(([m, v]) => (
                            <div key={m} className="flex justify-between text-[10px]">
                              <span style={{ color: MODULE_ACCENTS[m] }}>{MODULE_LABELS[m] || m}</span>
                              <span className="font-mono text-muted-foreground">{Number(v).toFixed(1)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                    <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-emerald-500/15 bg-emerald-500/[0.04] px-3 py-2">
                      <span className="text-[10px] uppercase tracking-wider text-emerald-300">Delta benefit</span>
                      <span className="font-mono text-sm text-emerald-300">
                        {(scenario.delta_benefit ?? 0) >= 0 ? "+" : ""}
                        {(scenario.delta_benefit ?? 0).toFixed(1)} points
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
