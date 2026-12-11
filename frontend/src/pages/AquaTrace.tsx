import { useMemo, useState } from "react";
import {
  Beaker,
  Droplets,
  FlaskConical,
  Gauge,
  Layers,
  Radar,
  RefreshCw,
  Waves,
} from "lucide-react";
import { AnalyzeResult, api, AquaSite } from "@/services/api";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/PageHeader";
import { ConfidenceBar, MetricCard, ScoreRing } from "@/components/Metrics";
import { EnvMap } from "@/components/EnvMap";
import { FactorBars, LimitationNote, UncertaintyInfo, UncertaintyNote } from "@/components/Evidence";
import { TrendArea } from "@/components/charts";
import { InterpolationCanvas, Surface } from "@/components/InterpolationCanvas";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RiskBadge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { formatDate, riskColor } from "@/lib/utils";

const PARAMETERS = ["pH", "TDS", "conductivity", "nitrate", "fluoride", "arsenic", "iron", "chloride"];
const PARAM_UNITS: Record<string, string> = {
  pH: "",
  TDS: "mg/L",
  conductivity: "µS/cm",
  nitrate: "mg/L",
  fluoride: "mg/L",
  arsenic: "mg/L",
  iron: "mg/L",
  chloride: "mg/L",
};

export default function AquaTrace() {
  const { toast } = useToast();
  const sites = useApi(() => api.aquaSites());
  const metrics = useApi(() => api.aquaMetrics());
  const interpolation = useApi(() => api.aquaInterpolation());
  const [selected, setSelected] = useState<AquaSite | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [param, setParam] = useState("arsenic");

  const stats = useMemo(() => {
    const list = sites.data || [];
    const scored = list.filter((s) => s.risk_score != null);
    return {
      total: list.length,
      avg: scored.length ? scored.reduce((a, s) => a + (s.risk_score || 0), 0) / scored.length : 0,
      high: list.filter((s) => s.risk_level === "high" || s.risk_level === "critical").length,
    };
  }, [sites.data]);

  const openSite = async (site: AquaSite) => {
    setSelected(site);
    setDetail(null);
    setAnalysis(null);
    setDetailLoading(true);
    try {
      setDetail(await api.aquaSite(site.site_id));
    } catch (e) {
      toast("error", "Could not load well detail", e instanceof Error ? e.message : undefined);
    } finally {
      setDetailLoading(false);
    }
  };

  const runAnalysis = async () => {
    if (!selected) return;
    setAnalyzing(true);
    try {
      const result = await api.aquaAnalyze(selected.site_id);
      setAnalysis(result);
      await Promise.all([sites.reload(), interpolation.reload()]);
      toast("success", "Groundwater risk analysis complete", `Score ${Number(result.risk_score).toFixed(1)}/100 · ${result.risk_level}`);
    } catch (e) {
      toast("error", "Analysis failed", e instanceof Error ? e.message : undefined);
    } finally {
      setAnalyzing(false);
    }
  };

  const paramHistory = useMemo(() => {
    const history = (detail?.parameter_history as Record<string, Array<{ value: number; observed_at?: string }>>) || {};
    return (history[param] || []).map((r) => ({ date: formatDate(r.observed_at), value: r.value }));
  }, [detail, param]);

  const surface = useMemo(() => {
    const data = interpolation.data as { surface?: Surface; samples?: Array<Record<string, number | string>> } | null;
    return {
      surface: data?.surface ?? null,
      samples: (data?.samples || []).map((s) => ({
        latitude: Number(s.latitude),
        longitude: Number(s.longitude),
        name: String(s.name),
      })),
    };
  }, [interpolation.data]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Module 02 · Groundwater Security Intelligence"
        title="AquaTrace"
        description="Groundwater quality intelligence, contamination-risk prediction and sampling prioritisation across monitored wells."
        actions={
          <Button variant="outline" size="sm" onClick={() => sites.reload()}>
            <RefreshCw className={sites.loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} /> Refresh
          </Button>
        }
      />

      {sites.error && <ErrorState message={sites.error} onRetry={sites.reload} />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Monitoring wells" value={stats.total} sub="Groundwater locations" icon={<Droplets className="h-4 w-4" />} accent="cyan" />
        <MetricCard label="Mean contamination risk" value={stats.avg.toFixed(1)} sub="Model estimate, 0–100" icon={<Gauge className="h-4 w-4" />} accent="emerald" />
        <MetricCard label="High / critical" value={stats.high} sub="Priority sampling candidates" icon={<FlaskConical className="h-4 w-4" />} accent="rose" />
        <MetricCard
          label="Spatial method"
          value={surface.surface?.method ? String(surface.surface.method).replace("-", " ") : "IDW"}
          sub="Risk-surface interpolation"
          icon={<Layers className="h-4 w-4" />}
          accent="violet"
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Interpolated Groundwater Risk Surface</CardTitle>
            <CardDescription>
              Spatial interpolation of latest risk scores with sampling density. Uncertain in data-sparse areas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {interpolation.loading ? (
              <Skeleton className="h-[260px]" />
            ) : (
              <InterpolationCanvas surface={surface.surface} samples={surface.samples} height={260} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Model Card</CardTitle>
              <CardDescription>RandomForest · synthetic demo training</CardDescription>
            </div>
            <Beaker className="h-4 w-4 text-cyan-400" />
          </CardHeader>
          <CardContent className="space-y-3">
            {metrics.loading ? (
              <Skeleton className="h-32" />
            ) : metrics.data ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Algorithm</span>
                  <span className="font-mono text-cyan-300">RandomForest Regressor</span>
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
                <LimitationNote>{metrics.data.note}</LimitationNote>
              </>
            ) : (
              <ErrorState message={metrics.error || "Metrics unavailable"} onRetry={metrics.reload} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Well Network</CardTitle>
            <CardDescription>Groundwater sampling locations</CardDescription>
          </CardHeader>
          <CardContent>
            {sites.loading ? (
              <Skeleton className="h-[300px]" />
            ) : (
              <EnvMap
                height="300px"
                sites={(sites.data || []).map((s) => ({
                  id: s.site_id,
                  name: s.name,
                  module: "aqua",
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

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Water Quality Register</CardTitle>
            <CardDescription>Latest indicator values · click a well to inspect history</CardDescription>
          </CardHeader>
          <CardContent>
            {sites.loading ? (
              <Skeleton className="h-48" />
            ) : !sites.data?.length ? (
              <EmptyState title="No groundwater sites registered" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Well</TableHead>
                    <TableHead>Region</TableHead>
                    <TableHead>Risk</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Key indicators</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sites.data.map((s) => (
                    <TableRow key={s.site_id} className="cursor-pointer" onClick={() => openSite(s)}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="text-muted-foreground">{s.region || "—"}</TableCell>
                      <TableCell><RiskBadge level={s.risk_level} /></TableCell>
                      <TableCell>
                        <span className="font-mono" style={{ color: riskColor(s.risk_level) }}>
                          {s.risk_score != null ? s.risk_score.toFixed(1) : "—"}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[220px] truncate text-[10px] text-muted-foreground">
                        {Object.entries(s.latest_parameters || {})
                          .slice(0, 3)
                          .map(([k, v]) => `${k} ${v.toFixed(2)}`)
                          .join(" · ") || "—"}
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
      </div>

      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name}
        description={`Groundwater intelligence · ${selected?.region || ""}`}
        className="max-w-3xl"
      >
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
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Contamination risk estimate</span>
                </div>
                <ConfidenceBar value={analysis ? Number(analysis.confidence) : selected?.confidence} label="Model confidence" />
                <p className="text-[10px] text-muted-foreground">
                  Latest evidence: {formatDate(String((detail?.risk_history as Array<{ assessed_at?: string }> | undefined)?.[0]?.assessed_at))}
                  {" · "}Model: {analysis?.model_version || "aqua-risk-v1.0.0"}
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
                  <CardHeader><CardTitle className="text-xs">Contributing parameters</CardTitle></CardHeader>
                  <CardContent>
                    <FactorBars factors={(analysis.contributing as never[]) || []} />
                    {Array.isArray(analysis.exceeded_parameters) && analysis.exceeded_parameters.length > 0 && (
                      <p className="mt-3 text-[10px] text-amber-300">
                        Indicative limit exceeded: {(analysis.exceeded_parameters as string[]).join(", ")}
                      </p>
                    )}
                  </CardContent>
                </Card>
                <Card className="bg-card/50">
                  <CardHeader><CardTitle className="text-xs">Recommended actions</CardTitle></CardHeader>
                  <CardContent className="space-y-1.5">
                    {((analysis.recommendations as string[]) || []).map((r, i) => (
                      <p key={i} className="flex gap-2 text-[11px] text-zinc-300"><span className="text-cyan-400">▸</span>{r}</p>
                    ))}
                  </CardContent>
                </Card>
              </div>
            )}

            {analysis && (
              <UncertaintyNote uncertainty={analysis.uncertainty as UncertaintyInfo | undefined} />
            )}

            <Card className="bg-card/50">
              <CardHeader><CardTitle className="text-xs">Indicator history</CardTitle></CardHeader>
              <CardContent>
                <Tabs value={param} onValueChange={setParam}>
                  <TabsList className="flex-wrap">
                    {PARAMETERS.map((p) => (
                      <TabsTrigger key={p} value={p}>{p}</TabsTrigger>
                    ))}
                  </TabsList>
                  <TabsContent value={param}>
                    {paramHistory.length ? (
                      <>
                        <TrendArea data={paramHistory} color="#22d3ee" unit={PARAM_UNITS[param]} />
                        <p className="mt-1 text-[10px] text-muted-foreground">Synthetic demo series · indicates trend only, not lab-confirmed measurements.</p>
                      </>
                    ) : (
                      <p className="py-6 text-center text-xs text-muted-foreground">No observations recorded for {param}.</p>
                    )}
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            <LimitationNote>
              Groundwater predictions are model estimates from water-quality indicators. They are NOT laboratory-confirmed
              results. Laboratory testing is required before treatment or health decisions. Interpolated surfaces are
              least reliable where sampling density is low.
            </LimitationNote>
          </div>
        )}
      </Dialog>
    </div>
  );
}