import { useMemo, useState } from "react";
import { Download, FileBarChart2, FileSpreadsheet, FileText, Loader2, Plus } from "lucide-react";
import { api, reportDownloadUrl, ReportRecord } from "@/services/api";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { HorizontalBars, RiskDistribution } from "@/components/charts";
import { formatDate } from "@/lib/utils";

export default function Reports() {
  const { toast } = useToast();
  const overview = useApi(() => api.overview());
  const sites = useApi(() => api.sites());
  const reports = useApi(() => api.reports());

  const [siteId, setSiteId] = useState("");
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<"html" | "csv" | "pdf">("html");
  const [generating, setGenerating] = useState(false);

  const generate = async () => {
    setGenerating(true);
    try {
      const record = await api.generateReport({
        site_id: siteId ? Number(siteId) : null,
        title: title || undefined,
        format,
      });
      toast("success", "Report generated", `${record.title} · ${record.format.toUpperCase()}`);
      setTitle("");
      await reports.reload();
      window.open(reportDownloadUrl(record), "_blank");
    } catch (e) {
      toast("error", "Report generation failed", e instanceof Error ? e.message : undefined);
    } finally {
      setGenerating(false);
    }
  };

  const moduleBars = useMemo(
    () =>
      Object.entries(overview.data?.module_summary || {}).map(([k, v]) => ({
        name: v.label,
        avg: v.avg_risk,
        key: k,
      })),
    [overview.data],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Outputs"
        title="Reports & Analytics"
        description="Generate professional environmental intelligence reports and review portfolio analytics."
      />

      <div className="grid gap-3 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Plus className="h-4 w-4 text-emerald-400" /> Generate Report</CardTitle>
            <CardDescription>Executive summary, site risk table, sources and limitations.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Site scope</Label>
              <Select className="mt-1" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                <option value="">All monitored sites</option>
                {(sites.data || []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Title (optional)</Label>
              <Input className="mt-1" placeholder="Environmental Intelligence Report" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <Label>Format</Label>
              <Select className="mt-1" value={format} onChange={(e) => setFormat(e.target.value as "html" | "csv" | "pdf")}>
                <option value="html">HTML (interactive / print to PDF)</option>
                <option value="csv">CSV (data export)</option>
                <option value="pdf">PDF (if renderer installed)</option>
              </Select>
            </div>
            <Button className="w-full" onClick={() => void generate()} disabled={generating}>
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileBarChart2 className="h-4 w-4" />}
              Generate report
            </Button>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              Reports state that risk scores are model estimates and list data sources and limitations.
            </p>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Report Library</CardTitle>
            <CardDescription>Previously generated outputs stored by the backend.</CardDescription>
          </CardHeader>
          <CardContent>
            {reports.loading ? (
              <Skeleton className="h-40" />
            ) : reports.error ? (
              <ErrorState message={reports.error} onRetry={reports.reload} />
            ) : !reports.data?.length ? (
              <EmptyState title="No reports yet" description="Generate your first environmental intelligence report." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Report</TableHead>
                    <TableHead>Format</TableHead>
                    <TableHead>Scope</TableHead>
                    <TableHead>Generated</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.data.map((r: ReportRecord) => (
                    <TableRow key={r.id}>
                      <TableCell className="max-w-[260px] truncate font-medium">{r.title}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1 uppercase text-muted-foreground">
                          {r.format === "csv" ? <FileSpreadsheet className="h-3 w-3 text-emerald-400" /> : r.format === "pdf" ? <FileText className="h-3 w-3 text-rose-400" /> : <FileText className="h-3 w-3 text-cyan-400" />}
                          {r.format}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.site_id ? `Site #${r.site_id}` : "All sites"}</TableCell>
                      <TableCell className="text-muted-foreground">{formatDate(r.generated_at)}</TableCell>
                      <TableCell>
                        <a href={reportDownloadUrl(r)} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="ghost"><Download className="h-3.5 w-3.5" /> Open</Button>
                        </a>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Portfolio Risk Distribution</CardTitle>
            <CardDescription>Latest assessment per site</CardDescription>
          </CardHeader>
          <CardContent>
            {overview.loading ? <Skeleton className="h-[190px]" /> : overview.data ? <RiskDistribution distribution={overview.data.risk_distribution} /> : <ErrorState message={overview.error || "Unavailable"} onRetry={overview.reload} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Average Risk by Module</CardTitle>
            <CardDescription>Normalised 0–100 scale</CardDescription>
          </CardHeader>
          <CardContent>
            {overview.loading ? (
              <Skeleton className="h-[220px]" />
            ) : (
              <HorizontalBars data={moduleBars} xKey="avg" yKey="name" colors={["#fb923c", "#22d3ee", "#34d399"]} unit="/100" />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}