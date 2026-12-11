import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Leaf,
  Mountain,
  Pickaxe,
  Radar,
  RefreshCw,
  Sprout,
  TrendingUp,
} from "lucide-react";
import { AnalyzeResult, api, MineSite } from "@/services/api";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/PageHeader";
import { ConfidenceBar, MetricCard, ScoreRing } from "@/components/Metrics";
import { EnvMap } from "@/components/EnvMap";
import { FactorBars, LimitationNote } from "@/components/Evidence";
import { TrendArea } from "@/components/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RiskBadge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { formatDate, riskColor } from "@/lib/utils";

export default function MineRegen() {
  const { toast } = useToast();
  const sites = useApi(() => api.mineSites());
  const metrics = useApi(() => api.mineMetrics());
  const [selected, setSelected] = useState<MineSite | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const stats = useMemo(() => {
    const list = sites.data || [];
    const scored = list.filter((s) => s.priority_score != null);
    const ndvis = list.filter((s) => s.ndvi != null);
    return {
      total: list.length,
      avg: scored.length ? scored.reduce((a, s) => a + (s.priority_score || 0), 0) / scored.length : 0,
      high: list.filter((s) => s.risk_level === "high" || s.risk_level === "critical").length,
      ndvi: ndvis.length ? ndvis.reduce((a, s) => a + (s.ndvi || 0), 0) / ndvis.length : 0,
    };
  }, [sites.data]);

  const openSite = async (site: MineSite) => {
    setSelected(site);
    setDetail(null);
    setAnalysis(null);
    setDetailLoading(true);
    try {
      setDetail(await api.mineSite(site.site_id));
    } catch (e) {
      toast("error", "Could not load mine detail", e instanceof Error ? e.message : undefined);
    } finally {
      setDetailLoading(false);
    }
  };

  const runAnalysis = async () => {
    if (!selected) return;
    setAnalyzing(true);
    try {
      const result = await api.mineAnalyze(selected.site_id);
      setAnalysis(result);
      await sites.reload();
      toast("success", "Restoration priority analysis complete", `Priority ${Number(result.priority_score).toFixed(1)}/100`);
    } catch (e) {
      toast("error", "Analysis failed", e instanceof Error ? e.message : undefined);
    } finally {
      setAnalyzing(false);
    }
  };

  const ndviHistory = useMemo(() => {
    const rows = (detail?.ndvi_history as Array<{ value: number; observed_at?: string }>) || [];
    return rows.map((r) => ({ date: formatDate(r.observed_at), value: r.value }));
  }, [detail]);

  const riskHistory = useMemo(() => {
    const rows = (detail?.risk_history as Array<{ score: number; assessed_at?: string }>) || [];
    return [...rows].reverse().map((r) => ({ date: formatDate(r.assessed_at), value: r.score }));
  }, [detail]);

  const priorityRange = analysis?.priority_range as
    | { min: number; max: number; basis: string }
    | undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Module 03 · Mine Land Restoration Intelligence"
        title="MineRegen"
        description="Spectral monitoring of mining disturbance, vegetation change detection, and an explainable restoration-priority score."
        actions={
          <Button variant="outline" size="sm" onClick={() => sites.reload()}>
            <RefreshCw className={sites.loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} /> Refresh
          </Button>
        }
      />

      {sites.error && <ErrorState message={sites.error} onRetry={sites.reload} />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Mining areas" value={stats.total} sub="Monitored sites" icon={<Mountain className="h-4 w-4" />} accent="emerald" />
        <MetricCard label="Mean restoration priority" value={stats.avg.toFixed(1)} sub="Explainable index, 0–100" icon={<Sprout className="h-4 w-4" />} accent="cyan" />
        <MetricCard label="High / critical priority" value={stats.high} sub="Candidates for restoration" icon={<Pickaxe className="h-4 w-4" />} accent="rose" />
        <MetricCard label="Mean NDVI" value={stats.ndvi.toFixed(3)} sub="Spectral vegetation indicator" icon={<Leaf className="h-4 w-4" />} accent="violet" />
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Mining Area Network</CardTitle>
            <CardDescription>Marker fill = module; ring = restoration priority level.</CardDescription>
          </CardHeader>
          <CardContent>
            {sites.loading ? (
              <Skeleton className="h-[340px]" />
            ) : (
              <EnvMap
                height="340px"
                sites={(sites.data || []).map((s) => ({
                  id: s.site_id,
                  name: s.name,
                  module: "mine",
                  region: s.region,
                  latitude: s.latitude,
                  longitude: s.longitude,
                  risk_level: s.risk_level,
                  score: s.priority_score,
                }))}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Model Card</CardTitle>
              <CardDescription>Land-cover classifier · synthetic spectral demo</CardDescription>
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </CardHeader>
          <CardContent className="space-y-3">
            {metrics.loading ? (
              <Skeleton className="h-32" />
            ) : metrics.data ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Algorithm</span>
                  <span className="font-mono text-emerald-300">RandomForest</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Version</span>
                  <span className="font-mono">{metrics.data.version}</span>
                </div>
                {Object.entries(metrics.data.metrics)
                  .filter(([k]) => !["dataset", "classes"].includes(k))
                  .map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between text-xs">
                      <span className="uppercase text-muted-foreground">{k.replace("_", " ")}</span>
                      <span className="font-mono text-cyan-300">{typeof v === "number" ? v.toFixed(3) : String(v)}</span>
                    </div>
                  ))}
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
          <CardTitle>Mining Register</CardTitle>
          <CardDescription>Vegetation indicators and restoration priority per area.</CardDescription>
        </CardHeader>
        <CardContent>
          {sites.loading ? (
            <Skeleton className="h-48" />
          ) : !sites.data?.length ? (
            <EmptyState title="No mining sites registered" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mining area</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Commodity</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>NDVI</TableHead>
                  <TableHead>NDWI</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sites.data.map((s) => (
                  <TableRow key={s.site_id} className="cursor-pointer" onClick={() => openSite(s)}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">{s.region || "—"}</TableCell>
                    <TableCell className="capitalize text-muted-foreground">{s.commodity || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{s.mining_type || "—"}</TableCell>
                    <TableCell className="font-mono">{s.ndvi != null ? s.ndvi.toFixed(3) : "—"}</TableCell>
                    <TableCell className="font-mono">{s.ndwi != null ? s.ndwi.toFixed(3) : "—"}</TableCell>
                    <TableCell><RiskBadge level={s.risk_level} /></TableCell>
                    <TableCell>
                      <span className="font-mono" style={{ color: riskColor(s.risk_level) }}>
                        {s.priority_score != null ? s.priority_score.toFixed(1) : "—"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); openSite(s); }}>Inspect</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name}
        description={`Mine land intelligence · ${selected?.region || ""}`}
        className="max-w-3xl"
      >
        {detailLoading ? (
          <Skeleton className="h-72" />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
              <ScoreRing score={analysis ? Number(analysis.priority_score) : selected?.priority_score || 0}
                level={analysis ? String(analysis.priority_level) : selected?.risk_level} />
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <RiskBadge level={analysis ? String(analysis.priority_level) : selected?.risk_level} />
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Restoration priority</span>
                </div>
                <ConfidenceBar value={analysis ? Number(analysis.confidence) : selected?.confidence} label="Evidence confidence" />
                <p className="text-[10px] text-muted-foreground">
                  Latest evidence: {formatDate(String((detail?.risk_history as Array<{ assessed_at?: string }> | undefined)?.[0]?.assessed_at))}
                  {" · "}Model: {analysis?.model_version || "mine-regen-v1.0.0"}
                </p>
              </div>
              <Button size="sm" onClick={runAnalysis} disabled={analyzing}>
                {analyzing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Radar className="h-3.5 w-3.5" />}
                {analyzing ? "Analysing…" : "Run AI analysis"}
              </Button>
            </div>

            {priorityRange && (
              <div className="rounded-lg border border-violet-500/20 bg-violet-500/[0.04] px-3 py-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
                  <span className="font-semibold uppercase tracking-wider text-violet-300">Priority sensitivity</span>
                  <span className="font-mono text-violet-100/80">
                    {priorityRange.min.toFixed(1)} – {priorityRange.max.toFixed(1)} / 100
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-violet-100/50">{priorityRange.basis}</p>
              </div>
            )}

            {analysis && (
              <div className="grid gap-3 md:grid-cols-2">
                <Card className="bg-card/50">
                  <CardHeader><CardTitle className="text-xs">Priority factors</CardTitle></CardHeader>
                  <CardContent><FactorBars factors={(analysis.factors as never[]) || []} /></CardContent>
                </Card>
                <Card className="bg-card/50">
                  <CardHeader><CardTitle className="text-xs">Restoration recommendations</CardTitle></CardHeader>
                  <CardContent className="space-y-1.5">
                    {((analysis.recommendations as string[]) || []).map((r, i) => (
                      <p key={i} className="flex gap-2 text-[11px] text-zinc-300"><span className="text-emerald-400">▸</span>{r}</p>
                    ))}
                  </CardContent>
                </Card>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <Card className="bg-card/50">
                <CardHeader><CardTitle className="text-xs">NDVI history (Sentinel-2-like)</CardTitle></CardHeader>
                <CardContent>
                  {ndviHistory.length ? <TrendArea data={ndviHistory} color="#34d399" /> : <p className="text-xs text-muted-foreground">No NDVI history.</p>}
                </CardContent>
              </Card>
              <Card className="bg-card/50">
                <CardHeader><CardTitle className="text-xs">Priority history</CardTitle></CardHeader>
                <CardContent>
                  {riskHistory.length ? <TrendArea data={riskHistory} color="#22d3ee" /> : <p className="text-xs text-muted-foreground">No assessments.</p>}
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1"><ArrowUpRight className="h-3 w-3 text-emerald-400" /> improving = NDVI rising</span>
              <span className="flex items-center gap-1"><ArrowDownRight className="h-3 w-3 text-rose-400" /> degrading = NDVI falling</span>
            </div>

            <LimitationNote>
              Spectral indices indicate vegetation and moisture conditions; they do NOT prove ecological recovery.
              A positive NDVI trend must be verified with field biodiversity and soil assessment.
            </LimitationNote>
          </div>
        )}
      </Dialog>
    </div>
  );
}