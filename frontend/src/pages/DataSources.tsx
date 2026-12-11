import { Database, ExternalLink, Globe2, Satellite } from "lucide-react";
import { api } from "@/services/api";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorState, Skeleton } from "@/components/ui/skeleton";
import { MODULE_LABELS } from "@/lib/utils";

const STATUS_VARIANT: Record<string, "default" | "cyan" | "warning" | "outline"> = {
  integrated: "default",
  "integration-ready": "cyan",
  planned: "outline",
};

export default function DataSources() {
  const sources = useApi(() => api.dataSources());
  const datasets = useApi(() => api.datasets());

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Provenance"
        title="Data Sources"
        description="Open environmental data catalogue with licensing, attribution and integration status. Demo data is always labelled."
      />

      {sources.error && <ErrorState message={sources.error} onRetry={sources.reload} />}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sources.loading
          ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40" />)
          : sources.data?.map((s) => (
              <Card key={s.id} className="transition-colors hover:border-white/[0.1]">
                <CardHeader className="flex-row items-start justify-between space-y-0">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {s.type === "satellite" ? <Satellite className="h-3.5 w-3.5 text-cyan-400" /> : s.type === "water" ? <Database className="h-3.5 w-3.5 text-blue-400" /> : <Globe2 className="h-3.5 w-3.5 text-emerald-400" />}
                      {s.name}
                    </CardTitle>
                    <CardDescription className="mt-0.5">{s.provider}</CardDescription>
                  </div>
                  <Badge variant={STATUS_VARIANT[s.status] || "outline"}>{s.status}</Badge>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {s.modules.map((m) => (
                      <span key={m} className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[9px] text-zinc-300">
                        {MODULE_LABELS[m] || m}
                      </span>
                    ))}
                  </div>
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>Resolution</span>
                    <span className="font-mono text-zinc-300">{s.resolution}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>License</span>
                    <span className="text-zinc-300">{s.license}</span>
                  </div>
                  <p className="text-[10px] leading-relaxed text-muted-foreground">{s.note}</p>
                  <p className="truncate border-t border-white/[0.04] pt-2 text-[9px] text-muted-foreground/70">
                    <ExternalLink className="mr-1 inline h-2.5 w-2.5" />
                    {s.attribution}
                  </p>
                </CardContent>
              </Card>
            ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Registered Datasets</CardTitle>
          <CardDescription>Metadata stored in the TerraSentinel database with provenance.</CardDescription>
        </CardHeader>
        <CardContent>
          {datasets.loading ? (
            <Skeleton className="h-32" />
          ) : datasets.error ? (
            <ErrorState message={datasets.error} onRetry={datasets.reload} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dataset</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>License</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Attribution</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(datasets.data || []).map((d) => (
                  <TableRow key={String(d.id)}>
                    <TableCell className="font-medium">{String(d.name)}</TableCell>
                    <TableCell className="text-muted-foreground">{String(d.source)}</TableCell>
                    <TableCell className="text-muted-foreground">{String(d.license ?? "—")}</TableCell>
                    <TableCell>
                      {d.is_simulated ? (
                        <Badge variant="warning">Synthetic demo</Badge>
                      ) : (
                        <Badge variant="default">Observed</Badge>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[320px] truncate text-[10px] text-muted-foreground">{String(d.attribution ?? "—")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="rounded-xl border border-amber-500/15 bg-amber-500/[0.03] p-4 text-[11px] leading-relaxed text-amber-100/70">
        <strong className="text-amber-300">Provenance policy.</strong> Every observation stores its source, observation
        date, simulation flag and dataset reference. Real datasets replace demo data through the same ingestion
        interface. Satellite resolutions are stated so users can judge what a sensor can and cannot support.
      </div>
    </div>
  );
}