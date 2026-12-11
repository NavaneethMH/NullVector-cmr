import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  Fuel,
  Gauge,
  Radar,
  RefreshCw,
  ShieldCheck,
  Wind,
} from "lucide-react";
import { AnalyzeResult, api, MethaneSite } from "@/services/api";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/PageHeader";
import { ConfidenceBar, MetricCard, ScoreRing } from "@/components/Metrics";
import { EnvMap } from "@/components/EnvMap";
import { FactorBars, LimitationNote, UncertaintyInfo, UncertaintyNote } from "@/components/Evidence";
import { TrendArea } from "@/components/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RiskBadge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { formatDate, riskColor } from "@/lib/utils";

export default function MethaneMap() {
  const { toast } = useToast();
  const sites = useApi(() => api.methaneSites());
  const metrics = useApi(() => api.methaneMetrics());
  const [selected, setSelected] = useState<MethaneSite | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const stats = useMemo(() => {
    const list = sites.data || [];
    const scored = list.filter((s) => s.risk_score != null);
    return {
      total: list.length,
      avg: scored.length ? scored.reduce((a, s) => a + (s.risk_score || 0), 0) / scored.length : 0,
      gasCollection: list.filter((s) => s.has_gas_collection).length,
      high: list.filter((s) => s.risk_level === "high" || s.risk_level === "critical").length,
    };
  }, [sites.data]);

  const openSite = async (site: MethaneSite) => {
    setSelected(site);
    setDetail(null);
    setAnalysis(null);
    setDetailLoading(true);
    try {
      const d = await api.methaneSite(site.site_id);
      setDetail(d);
    } catch (e) {
      toast("error", "Could not load site detail", e instanceof Error ? e.message : undefined);
    } finally {
      setDetailLoading(false);
    }
  };

  const runAnalysis = async () => {
    if (!selected) return;
    setAnalyzing(true);
    try {
      const result = await api.methaneAnalyze(selected.site_id);
      setAnalysis(result);
      await sites.reload();
      toast("success", "Methane risk analysis complete", `Score ${Number(result.risk_score).toFixed(1)}/100 · ${result.risk_level}`);
    } catch (e) {
      toast("error", "Analysis failed", e instanceof Error ? e.message : undefined);
    } finally {
      setAnalyzing(false);
    }
  };

  const ch4History = useMemo(() => {
    const rows = (detail?.ch4_history as Array<{ value: number; observed_at?: string }>) || [];
    return rows.map((r) => ({ date: formatDate(r.observed_at), value: r.value }));
  }, [detail]);

  const riskHistory = useMemo(() => {
    const rows = (detail?.risk_history as Array<{ score: number; assessed_at?: string }>) || [];
    return [...rows].reverse().map((r) => ({ date: formatDate(r.assessed_at), value: r.score }));
  }, [detail]);

  const factors = useMemo(() => {
    if (analysis?.top_factors) return analysis.top_factors as never[];
    const stored = (detail as { risk_history?: unknown[] } | null)?.risk_history;
    if (Array.isArray(stored) && stored.length) return ((stored[0] as Record<string, unknown>).factors as never[]) || [];
    return [];
  }, [analysis, detail]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Module 01 · Landfill Methane Intelligence"
        title="MethaneMap"
        description="Identify potential methane emission hotspots around landfills, estimate investigation-priority risk, and plan mitigation. Satellite constraints are stated honestly."
        actions={
          <Button variant="outline" size="sm" onClick={() => sites.reload()}>
            <RefreshCw className={sites.loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} /> Refresh
          </Button>
        }
      />

      {sites.error && <ErrorState message={sites.error} onRetry={sites.reload} />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Landfills monitored" value={stats.total} sub="Registered landfill sites" icon={<Fuel className="h-4 w-4" />} accent="orange" />
        <MetricCard label="Mean risk score" value={stats.avg.toFixed(1)} sub="Model estimate, 0–100" icon={<Gauge className="h-4 w-4" />} accent="emerald" />
        <MetricCard label="High / critical" value={stats.high} sub="Sites needing investigation" icon={<AlertTriangle className="h-4 w-4" />} accent="rose" />
        <MetricCard label="Gas collection present" value={`${stats.gasCollection}/${stats.total}`} sub="Existing capture infrastructure" icon={<Wind className="h-4 w-4" />} accent="cyan" />
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Landfill Network</CardTitle>
            <CardDescription>Marker fill = module; ring = estimated risk level.</CardDescription>
          </CardHeader>
          <CardContent>
            {sites.loading ? (
              <Skeleton className="h-[360px]" />
            ) : (
              <EnvMap
                height="360px"
                sites={(sites.data || []).map((s) => ({
                  id: s.site_id,
                  name: s.name,
                  module: "methane",
                  region: s.region,
                  latitude: s.latitude,
                  longitude: s.longitude,
                  risk_level: s.risk_level,
                  score: s.risk_score,
                }))}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Model Card</CardTitle>
              <CardDescription>Real trained model, synthetic demo training data</CardDescription>
            </div>
            <BrainCircuit className="h-4 w-4 text-emerald-400" />
          </CardHeader>
          <CardContent className="space-y-3">
            {metrics.loading ? (
              <Skeleton className="h-32" />
            ) : metrics.data ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Algorithm</span>
                  <span className="font-mono text-emerald-300">XGBoost Regressor</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Version</span>
                  <span className="font-mono">{metrics.data.version}</span>
                </div>
                {Object.entries(metrics.data.metrics)
                  .filter(([k]) => !["dataset", "n_train", "n_test"].includes(k))
                  .map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between text-xs">
                      <span className="uppercase text-muted-foreground">{k.replace("_", " ")}</span>
                      <span className="font-mono text-cyan-300">{typeof v === "number" ? v.toFixed(3) : String(v)}</span>
                    </div>
                  ))}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Training samples</span>
                  <span className="font-mono">{String(metrics.data.metrics.n_train ?? "—")}</span>
                </div>
                <LimitationNote>{metrics.data.note}</LimitationNote>
              </>
            ) : (
              <ErrorState message={metrics.error || "Metrics unavailable"} onRetry={metrics.reload} />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monitoring Register</CardTitle>
          <CardDescription>Select a landfill to inspect evidence and run the methane risk model.</CardDescription>
        </CardHeader>
        <CardContent>
          {sites.loading ? (
            <Skeleton className="h-48" />
          ) : !sites.data?.length ? (
            <EmptyState title="No landfill sites registered" description="Seed the demo dataset or register a landfill." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Landfill</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead>Gas collection</TableHead>
                  <TableHead>Cover</TableHead>
                  <TableHead>Risk</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Assessed</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sites.data.map((s) => (
                  <TableRow key={s.site_id} className="cursor-pointer" onClick={() => openSite(s)}>
                    <TableCell className="font-medium text-foreground">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">{s.region || "—"}</TableCell>
                    <TableCell className="font-mono">{s.area_hectares ? `${s.area_hectares.toFixed(0)} ha` : "—"}</TableCell>
                    <TableCell>
                      {s.has_gas_collection ? (
                        <span className="flex items-center gap-1 text-emerald-300"><ShieldCheck className="h-3 w-3" /> Yes</span>
                      ) : (
                        <span className="flex items-center gap-1 text-rose-300"><AlertTriangle className="h-3 w-3" /> No</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{s.cover_type || "—"}</TableCell>
                    <TableCell><RiskBadge level={s.risk_level} /></TableCell>
                    <TableCell>
                      <span className="font-mono" style={{ color: riskColor(s.risk_level) }}>
                        {s.risk_score != null ? s.risk_score.toFixed(1) : "—"}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(s.assessed_at)}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); openSite(s); }}>
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Detail dialog */}
      <Dialog open={!!selected} onClose={() => setSelected(null)} title={selected?.name} description={`Landfill intelligence · ${selected?.region || ""}`} className="max-w-3xl">
        {detailLoading ? (
          <Skeleton className="h-72" />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
              <ScoreRing score={analysis ? Number(analysis.risk_score) : selected?.risk_score || 0}
                level={analysis ? String(analysis.risk_level) : selected?.risk_level} />
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <RiskBadge level={analysis ? String(analysis.risk_level) : selected?.risk_level} />
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Estimated priority risk</span>
                </div>
                <ConfidenceBar value={analysis ? Number(analysis.confidence) : selected?.confidence} label="Model confidence" />
                <p className="text-[10px] text-muted-foreground">
                  Evidence date: {formatDate(String((detail?.risk_history as Array<{ assessed_at?: string }> | undefined)?.[0]?.assessed_at || selected?.assessed_at))}
                  {" · "}Model: {analysis?.model_version || "methane-hotspot-v1.0.0"}
                </p>
              </div>
              <Button size="sm" onClick={runAnalysis} disabled={analyzing}>
                {analyzing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Radar className="h-3.5 w-3.5" />}
                {analyzing ? "Analysing…" : "Run AI analysis"}
              </Button>
            </div>

            {analysis && (
              <div className="grid gap-3 md:grid-cols-2">
                <Card className="bg-card/50">
                  <CardHeader><CardTitle className="text-xs">Top contributing factors</CardTitle></CardHeader>
                  <CardContent>{factors.length ? <FactorBars factors={factors} /> : <p className="text-xs text-muted-foreground">No factor breakdown.</p>}</CardContent>
                </Card>
                <Card className="bg-card/50">
                  <CardHeader><CardTitle className="text-xs">Recommended next investigations</CardTitle></CardHeader>
                  <CardContent className="space-y-1.5">
                    {((analysis.recommendations as string[]) || []).map((r, i) => (
                      <p key={i} className="flex gap-2 text-[11px] text-zinc-300"><span className="text-emerald-400">▸</span>{r}</p>
                    ))}
                  </CardContent>
                </Card>
              </div>
            )}

            {analysis && (
              <UncertaintyNote uncertainty={analysis.uncertainty as UncertaintyInfo | undefined} />
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <Card className="bg-card/50">
                <CardHeader><CardTitle className="text-xs">Methane indicator history (ppb)</CardTitle></CardHeader>
                <CardContent>
                  {ch4History.length ? <TrendArea data={ch4History} color="#fb923c" unit="ppb" /> : <p className="text-xs text-muted-foreground">No history recorded.</p>}
                </CardContent>
              </Card>
              <Card className="bg-card/50">
                <CardHeader><CardTitle className="text-xs">Risk assessment history</CardTitle></CardHeader>
                <CardContent>
                  {riskHistory.length ? <TrendArea data={riskHistory} color="#10b981" /> : <p className="text-xs text-muted-foreground">No assessments recorded.</p>}
                </CardContent>
              </Card>
            </div>

            <LimitationNote>
              Satellite methane instruments (TROPOMI at ~5.5×7 km; EMIT at ~60 m) cannot reliably resolve an individual
              landfill plume. Scores are model estimates from site characteristics and methane-related indicators, not
              measured emission rates.
            </LimitationNote>
          </div>
        )}
      </Dialog>
    </div>
  );
}