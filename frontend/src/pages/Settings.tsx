import { useEffect, useState } from "react";
import { Activity, Cpu, Database, Github, HeartPulse, Info, MonitorPlay, Zap } from "lucide-react";
import { api } from "@/services/api";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";

export default function Settings() {
  const health = useApi(() => api.health());
  const methane = useApi(() => api.methaneMetrics());
  const aqua = useApi(() => api.aquaMetrics());
  const mine = useApi(() => api.mineMetrics());
  const { toast } = useToast();
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem("ts.reduceMotion") === "1");

  useEffect(() => {
    localStorage.setItem("ts.reduceMotion", reduceMotion ? "1" : "0");
    document.documentElement.style.scrollBehavior = reduceMotion ? "auto" : "";
    document.documentElement.classList.toggle("motion-reduce", reduceMotion);
  }, [reduceMotion]);

  const modelCards = [
    { key: "methane", name: "MethaneMap · XGBoost", data: methane },
    { key: "aqua", name: "AquaTrace · RandomForest", data: aqua },
    { key: "mine", name: "MineRegen · RandomForest", data: mine },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="System"
        title="Settings"
        description="Runtime configuration, model registry and environment diagnostics."
      />

      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><HeartPulse className="h-4 w-4 text-emerald-400" /> System Health</CardTitle>
            <CardDescription>Live backend diagnostics</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {health.loading ? (
              <Skeleton className="h-24" />
            ) : health.error ? (
              <ErrorState message={health.error} onRetry={health.reload} />
            ) : (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">API</span>
                  <Badge variant={health.data?.status === "ok" ? "default" : "warning"}>{health.data?.status}</Badge>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Database</span>
                  <Badge variant={health.data?.database === "ok" ? "default" : "destructive"}>{health.data?.database}</Badge>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Demo mode</span>
                  <Badge variant="warning">{health.data?.demo_mode ? "Enabled" : "Disabled"}</Badge>
                </div>
                <Button variant="outline" size="sm" className="w-full" onClick={() => health.reload()}>
                  <Activity className="h-3.5 w-3.5" /> Re-check
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MonitorPlay className="h-4 w-4 text-cyan-400" /> Interface Preferences</CardTitle>
            <CardDescription>Stored locally in this browser</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.05] px-3 py-2.5">
              <div>
                <p className="text-xs font-medium">Reduce motion</p>
                <p className="text-[10px] text-muted-foreground">Disable non-essential animations</p>
              </div>
              <input
                type="checkbox"
                checked={reduceMotion}
                onChange={(e) => {
                  setReduceMotion(e.target.checked);
                  toast("info", "Preference saved", e.target.checked ? "Motion reduced" : "Motion restored");
                }}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
            <div className="rounded-lg border border-white/[0.05] px-3 py-2.5">
              <p className="text-xs font-medium">API base URL</p>
              <p className="mt-0.5 font-mono text-[10px] text-cyan-300">
                {import.meta.env.VITE_API_BASE_URL || "/api/v1 (proxied to :8000)"}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.05] px-3 py-2.5">
              <p className="text-xs font-medium">API documentation</p>
              <a href="http://127.0.0.1:8000/docs" target="_blank" rel="noreferrer" className="mt-0.5 flex items-center gap-1 text-[10px] text-emerald-300 hover:underline">
                <Zap className="h-2.5 w-2.5" /> Open Swagger UI (/docs)
              </a>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Info className="h-4 w-4 text-violet-400" /> About</CardTitle>
            <CardDescription>Build information</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <p className="font-display text-base font-semibold">Terra<span className="text-emerald-400">Sentinel</span></p>
            <p className="text-[11px] text-muted-foreground">Detect. Predict. Protect. Restore.</p>
            <div className="flex items-center justify-between pt-1 text-[11px]"><span className="text-muted-foreground">Version</span><span className="font-mono">0.1.0</span></div>
            <div className="flex items-center justify-between text-[11px]"><span className="text-muted-foreground">Frontend</span><span className="font-mono">React · TypeScript · Vite</span></div>
            <div className="flex items-center justify-between text-[11px]"><span className="text-muted-foreground">Backend</span><span className="font-mono">FastAPI · SQLAlchemy</span></div>
            <div className="flex items-center justify-between text-[11px]"><span className="text-muted-foreground">Spatial</span><span className="font-mono">PostgreSQL · PostGIS</span></div>
            <div className="flex items-center justify-between text-[11px]"><span className="text-muted-foreground">Optimisation</span><span className="font-mono">Google OR-Tools</span></div>
            <div className="flex items-center justify-between pt-1 text-[11px]">
              <span className="text-muted-foreground">Deployment</span>
              <span className="font-mono text-emerald-300">local-first · Render/Vercel ready</span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground">Source</span>
              <span className="font-mono text-muted-foreground">git workspace (offline)</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Cpu className="h-4 w-4 text-emerald-400" /> Model Registry</CardTitle>
          <CardDescription>Trained models served by this deployment. All metrics measured on synthetic demo holdouts.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          {modelCards.map(({ key, name, data }) => (
            <div key={key} className="rounded-lg border border-white/[0.05] bg-white/[0.015] p-3">
              <p className="text-[11px] font-semibold">{name}</p>
              {data.loading ? (
                <Skeleton className="mt-2 h-16" />
              ) : data.data ? (
                <div className="mt-2 space-y-1">
                  {Object.entries(data.data.metrics)
                    .filter(([k]) => !["dataset", "n_train", "n_test", "classes"].includes(k))
                    .map(([k, v]) => (
                      <div key={k} className="flex justify-between text-[10px]">
                        <span className="uppercase text-muted-foreground">{k.replace("_", " ")}</span>
                        <span className="font-mono text-cyan-300">{typeof v === "number" ? v.toFixed(3) : String(v)}</span>
                      </div>
                    ))}
                  <p className="pt-1 text-[9px] uppercase tracking-wider text-muted-foreground">
                    dataset: {String(data.data.metrics.dataset ?? "synthetic")}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-[10px] text-rose-300">{data.error || "Unavailable"}</p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Database className="h-4 w-4 text-cyan-400" /> Data & Security Policy</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-[11px] leading-relaxed text-muted-foreground md:grid-cols-2">
          <p>· Credentials live in environment variables; <span className="font-mono">.env</span> is excluded from version control and only <span className="font-mono">.env.example</span> is committed.</p>
          <p>· All database access is parameterised through the SQLAlchemy ORM (no string-built SQL).</p>
          <p>· CORS is restricted to configured frontend origins.</p>
          <p>· Synthetic demo observations carry <span className="font-mono">is_simulated=true</span> and are visibly labelled in the UI.</p>
          <p>· Model outputs store model name, version, inputs and confidence for auditability.</p>
          <p>· Predictions are presented as estimates; laboratory or field verification is recommended before action.</p>
        </CardContent>
      </Card>
    </div>
  );
}