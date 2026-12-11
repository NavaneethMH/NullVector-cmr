import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Database,
  Droplets,
  Fuel,
  MapPin,
  Mountain,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
} from "lucide-react";
import { api } from "@/services/api";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/PageHeader";
import { MetricCard, ScoreRing } from "@/components/Metrics";
import { EnvMap, MapSite } from "@/components/EnvMap";
import { ModuleBenchmark, RiskDistribution } from "@/components/charts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RiskBadge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { EmptyState, ErrorState, Skeleton, SkeletonCard } from "@/components/ui/skeleton";
import { formatDate, MODULE_ACCENTS, MODULE_LABELS } from "@/lib/utils";

const SEVERITIES = ["all", "critical", "high", "medium", "low"];

export default function CommandCenter() {
  const navigate = useNavigate();
  const overview = useApi(() => api.overview());
  const sites = useApi(() => api.sites());
  const regions = useApi(() => api.regions());

  const [moduleFilter, setModuleFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [search, setSearch] = useState("");

  const riskBySite = useMemo(() => {
    const map = new Map<number, { level: string; score: number }>();
    overview.data?.high_risk_locations.forEach((h) => map.set(h.site_id, { level: h.risk_level, score: h.score }));
    return map;
  }, [overview.data]);

  const mapSites: MapSite[] = useMemo(() => {
    return (sites.data || [])
      .map((s) => ({
        id: s.id,
        name: s.name,
        module: s.module,
        region: s.region,
        latitude: s.latitude,
        longitude: s.longitude,
        risk_level: riskBySite.get(s.id)?.level,
        score: riskBySite.get(s.id)?.score,
      }))
      .filter((s) => moduleFilter === "all" || s.module === moduleFilter)
      .filter((s) => severityFilter === "all" || s.risk_level === severityFilter)
      .filter((s) => regionFilter === "all" || s.region === regionFilter)
      .filter((s) => !search || s.name.toLowerCase().includes(search.toLowerCase()));
  }, [sites.data, riskBySite, moduleFilter, severityFilter, regionFilter, search]);

  const loading = overview.loading || sites.loading;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Unified Environmental Intelligence"
        title="Command Center"
        description="One operating picture across landfill methane, groundwater security and mine restoration. Detect threats, predict risks, and direct interventions."
        actions={
          <Button variant="outline" size="sm" onClick={() => { overview.reload(); sites.reload(); }} disabled={loading}>
            <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} /> Refresh
          </Button>
        }
      />

      {(overview.error || sites.error) && (
        <ErrorState message={overview.error || sites.error || ""} onRetry={() => { overview.reload(); sites.reload(); }} />
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {loading && !overview.data
          ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
          : overview.data && (
              <>
                <MetricCard label="Monitored sites" value={overview.data.total_sites} sub="Across three environmental modules" icon={<MapPin className="h-4 w-4" />} accent="cyan" />
                <MetricCard
                  label="Overall risk index"
                  value={overview.data.overall_risk_index.toFixed(1)}
                  sub="Mean normalised model score (0–100)"
                  icon={<Activity className="h-4 w-4" />}
                  accent="emerald"
                />
                <MetricCard
                  label="High / critical sites"
                  value={(overview.data.risk_distribution.critical || 0) + (overview.data.risk_distribution.high || 0)}
                  sub={`${overview.data.risk_distribution.critical || 0} critical · ${overview.data.risk_distribution.high || 0} high`}
                  icon={<ShieldAlert className="h-4 w-4" />}
                  accent="rose"
                />
                <MetricCard
                  label="Active recommendations"
                  value={overview.data.active_recommendations}
                  sub="Interventions awaiting decision"
                  icon={<Target className="h-4 w-4" />}
                  accent="violet"
                />
              </>
            )}
      </div>

      {/* Map + panel */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row flex-wrap items-end justify-between gap-2">
            <div>
              <CardTitle>Regional Intelligence Map</CardTitle>
              <CardDescription>Sites by module, severity and region. Ring colour = risk level.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Select className="h-8 w-28 text-xs" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
                <option value="all">All modules</option>
                <option value="methane">MethaneMap</option>
                <option value="aqua">AquaTrace</option>
                <option value="mine">MineRegen</option>
              </Select>
              <Select className="h-8 w-28 text-xs" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>{s === "all" ? "All severity" : s}</option>
                ))}
              </Select>
              <Select className="h-8 w-28 text-xs" value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)}>
                <option value="all">All regions</option>
                {(regions.data || []).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </Select>
              <input
                className="h-8 w-36 rounded-md border border-input bg-black/20 px-2 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                placeholder="Search site…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent>
            {sites.loading ? (
              <Skeleton className="h-[420px] w-full" />
            ) : (
              <EnvMap sites={mapSites} height="420px" onSelect={(s) => navigate(`/${s.module}`)} />
            )}
            <p className="mt-2 text-[10px] text-muted-foreground">
              {mapSites.length} of {sites.data?.length ?? 0} sites shown · Demo coordinates reference real places; observations are synthetic and labelled.
            </p>
          </CardContent>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle>Risk Distribution</CardTitle>
              <CardDescription>Latest assessment per site</CardDescription>
            </CardHeader>
            <CardContent>
              {overview.data ? <RiskDistribution distribution={overview.data.risk_distribution} /> : <Skeleton className="h-[190px]" />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Module Benchmark</CardTitle>
              <CardDescription>Average normalised risk per module</CardDescription>
            </CardHeader>
            <CardContent>
              {overview.data ? <ModuleBenchmark summary={overview.data.module_summary} /> : <Skeleton className="h-[190px]" />}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Module status strip */}
      <div className="grid gap-3 md:grid-cols-3">
        {overview.data
          ? Object.entries(overview.data.module_summary).map(([key, m]) => {
              const Icon = key === "methane" ? Fuel : key === "aqua" ? Droplets : Mountain;
              return (
                <button
                  key={key}
                  onClick={() => navigate(`/${key}`)}
                  className="group flex items-center gap-4 rounded-xl border border-white/[0.06] bg-card/70 p-4 text-left transition-all hover:border-emerald-500/25 hover:bg-emerald-500/[0.03]"
                >
                  <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-2.5" style={{ color: MODULE_ACCENTS[key] }}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{m.label}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {m.sites} sites · avg risk {m.avg_risk.toFixed(1)} · {m.critical} critical
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-400" />
                </button>
              );
            })
          : Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
      </div>

      {/* High-risk + events */}
      <div className="grid gap-3 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Priority Locations</CardTitle>
              <CardDescription>Highest latest risk scores across modules</CardDescription>
            </div>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </CardHeader>
          <CardContent className="space-y-1">
            {overview.loading && <Skeleton className="h-40" />}
            {overview.data?.high_risk_locations.length === 0 && (
              <EmptyState title="No high-risk locations" description="All assessed sites are currently below the high-risk threshold." />
            )}
            {overview.data?.high_risk_locations.map((h, idx) => (
              <button
                key={h.site_id}
                onClick={() => navigate(`/${h.module}`)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-white/[0.03]"
              >
                <span className="w-5 font-mono text-[10px] text-muted-foreground">{String(idx + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{h.name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {MODULE_LABELS[h.module]} · {h.region || "Region n/a"} · {formatDate(h.assessed_at)}
                  </p>
                </div>
                <RiskBadge level={h.risk_level} />
                <span className="w-12 text-right font-mono text-xs text-foreground">{h.score.toFixed(1)}</span>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Detection Events</CardTitle>
              <CardDescription>Latest observations in the intelligence store</CardDescription>
            </div>
            <Database className="h-4 w-4 text-cyan-400" />
          </CardHeader>
          <CardContent className="max-h-[340px] space-y-2 overflow-y-auto">
            {overview.loading && <Skeleton className="h-40" />}
            {overview.data?.recent_events.map((e, i) => (
              <div key={i} className="flex items-center gap-3 rounded-lg border border-white/[0.04] bg-white/[0.015] px-3 py-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: MODULE_ACCENTS["methane"] }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-medium">{e.site_name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {e.parameter} · {e.source || "source n/a"}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-foreground">
                  {e.value.toFixed(2)} <span className="text-muted-foreground">{e.unit}</span>
                </span>
                {e.is_simulated && (
                  <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1 py-0.5 text-[8px] font-semibold uppercase text-amber-300">
                    Sim
                  </span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* AI callout */}
      <div className="relative overflow-hidden rounded-xl border border-emerald-500/15 bg-gradient-to-r from-emerald-500/[0.06] via-transparent to-cyan-500/[0.05] p-5">
        <div className="subtle-grid absolute inset-0 opacity-40" />
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5">
            <Sparkles className="h-5 w-5 text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Ask Sentinel AI to triage the whole portfolio</p>
            <p className="text-xs text-muted-foreground">
              “Which monitored location needs attention first?” · “What interventions fit within ₹5 lakh?” · “Explain why this location is high risk.”
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ScoreRing score={overview.data?.overall_risk_index ?? 0} size={72} />
            <Button size="sm" onClick={() => navigate("/sentinel-ai")}>
              Open Sentinel AI <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}