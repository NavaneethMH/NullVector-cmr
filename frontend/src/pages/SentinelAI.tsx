import { Fragment, useEffect, useRef, useState } from "react";
import {
  Bot,
  CornerDownLeft,
  Loader2,
  MapPin,
  Search,
  ShieldQuestion,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { AIQueryResult, api } from "@/services/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { MODULE_LABELS } from "@/lib/utils";
import { useNavigate } from "react-router-dom";

interface ChatEntry {
  id: number;
  role: "user" | "assistant";
  content: string;
  result?: AIQueryResult;
}

const SUGGESTIONS = [
  "Which monitored location needs attention first?",
  "Which landfill has the highest methane-related risk?",
  "Where should groundwater sampling be prioritised?",
  "Which mining location needs restoration first?",
  "What environmental risks are increasing?",
  "What interventions can be implemented within a budget of 50 lakh?",
  "Explain why the top location has been classified as high risk.",
];

function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-1">
      {text.split("\n").map((line, li) => {
        const isBullet = line.trim().startsWith("- ");
        const content = isBullet ? line.trim().slice(2) : line;
        const parts = content.split(/(\*\*[^*]+\*\*)/g);
        const rendered = parts.map((p, i) =>
          p.startsWith("**") && p.endsWith("**") ? (
            <strong key={i} className="font-semibold text-emerald-300">{p.slice(2, -2)}</strong>
          ) : (
            <Fragment key={i}>{p}</Fragment>
          ),
        );
        if (!content.trim()) return <div key={li} className="h-1" />;
        return isBullet ? (
          <div key={li} className="flex gap-2 text-[12px] leading-relaxed text-zinc-300">
            <span className="mt-0.5 text-emerald-400">▸</span>
            <span>{rendered}</span>
          </div>
        ) : (
          <p key={li} className="text-[12px] leading-relaxed text-zinc-200">{rendered}</p>
        );
      })}
    </div>
  );
}

function AssistantExtras({ result }: { result: AIQueryResult }) {
  const navigate = useNavigate();
  return (
    <div className="mt-3 space-y-2.5">
      {result.tool_calls.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {result.tool_calls.map((t, i) => (
            <span key={i} className="inline-flex items-center gap-1 rounded border border-cyan-500/20 bg-cyan-500/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
              <Wrench className="h-2.5 w-2.5" /> {t.tool}
              {t.result_summary ? ` · ${t.result_summary}` : ""}
            </span>
          ))}
        </div>
      )}
      {result.evidence.length > 0 && (
        <div className="grid gap-1 sm:grid-cols-2">
          {result.evidence.map((e, i) => (
            <div key={i} className="rounded border border-white/[0.05] bg-black/20 px-2 py-1">
              <p className="text-[9px] uppercase tracking-wider text-muted-foreground">{e.label}</p>
              <p className="font-mono text-[10px] text-zinc-200">{e.value}</p>
            </div>
          ))}
        </div>
      )}
      {result.recommendations.length > 0 && (
        <div className="rounded border border-emerald-500/15 bg-emerald-500/[0.04] px-2.5 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-emerald-300">Recommended next step</p>
          {result.recommendations.map((r, i) => (
            <p key={i} className="mt-0.5 text-[11px] text-emerald-100/80">{r}</p>
          ))}
        </div>
      )}
      {result.sites.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {result.sites.slice(0, 5).map((s, i) => (
            <button
              key={i}
              onClick={() => navigate(`/${String(s.module || "methane")}`)}
              className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[9px] text-zinc-300 hover:border-emerald-500/30 hover:text-emerald-300"
            >
              <MapPin className="h-2.5 w-2.5" /> {String(s.site_name || "site")}
            </button>
          ))}
        </div>
      )}
      <div className="rounded border border-amber-500/10 bg-amber-500/[0.02] px-2 py-1.5">
        <p className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-amber-300/80">
          <ShieldQuestion className="h-2.5 w-2.5" /> Limitations · engine: {result.fallback_engine}
        </p>
        {result.limitations.map((l, i) => (
          <p key={i} className="text-[10px] leading-relaxed text-amber-100/50">· {l}</p>
        ))}
      </div>
    </div>
  );
}

export default function SentinelAIPage() {
  const { toast } = useToast();
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [module, setModule] = useState("");
  const [busy, setBusy] = useState(false);
  const counter = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [entries, busy]);

  const send = async (text?: string) => {
    const query = (text ?? input).trim();
    if (!query || busy) return;
    setInput("");
    const userEntry: ChatEntry = { id: ++counter.current, role: "user", content: query };
    setEntries((prev) => [...prev, userEntry]);
    setBusy(true);
    try {
      const result = await api.aiQuery(query, module || undefined);
      setEntries((prev) => [
        ...prev,
        { id: ++counter.current, role: "assistant", content: result.answer, result },
      ]);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Query failed";
      setEntries((prev) => [
        ...prev,
        { id: ++counter.current, role: "assistant", content: `I could not complete that query: ${message}` },
      ]);
      toast("error", "Sentinel AI query failed", message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-8.5rem)] flex-col space-y-4">
      <PageHeader
        eyebrow="Unified Environmental Intelligence Assistant"
        title="Sentinel AI"
        description="Cross-module reasoning over the TerraSentinel intelligence store. Answers are grounded in stored records with evidence, dates and limitations."
        actions={
          <Select className="h-8 w-36 text-xs" value={module} onChange={(e) => setModule(e.target.value)}>
            <option value="">All modules</option>
            <option value="methane">MethaneMap</option>
            <option value="aqua">AquaTrace</option>
            <option value="mine">MineRegen</option>
          </Select>
        }
      />

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-4">
        <Card className="flex min-h-0 flex-col lg:col-span-3">
          <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            {entries.length === 0 && (
              <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3">
                  <Sparkles className="h-6 w-6 text-emerald-400" />
                </div>
                <p className="mt-3 font-display text-base font-semibold">Environmental intelligence, grounded</p>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  Ask about risk priorities, contamination hotspots, restoration targets or budget-constrained intervention
                  planning. I query the TerraSentinel database and cite what I find.
                </p>
              </div>
            )}

            {entries.map((entry) => (
              <div
                key={entry.id}
                className={
                  entry.role === "user"
                    ? "ml-auto max-w-[80%] rounded-xl rounded-br-sm border border-emerald-500/20 bg-emerald-500/[0.08] px-3.5 py-2.5"
                    : "mr-auto max-w-[92%] rounded-xl rounded-bl-sm border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5"
                }
              >
                <div className="mb-1 flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {entry.role === "user" ? <User className="h-2.5 w-2.5" /> : <Bot className="h-2.5 w-2.5 text-emerald-400" />}
                  {entry.role === "user" ? "You" : "Sentinel AI"}
                </div>
                {entry.role === "user" ? (
                  <p className="text-[12px] text-zinc-200">{entry.content}</p>
                ) : (
                  <>
                    <RichText text={entry.content} />
                    {entry.result && <AssistantExtras result={entry.result} />}
                  </>
                )}
              </div>
            ))}

            {busy && (
              <div className="mr-auto flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-[11px] text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                Querying modules and scoring evidence…
              </div>
            )}
            <div ref={bottomRef} />
          </CardContent>

          <div className="border-t border-white/[0.05] p-3">
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  className="h-10 w-full rounded-lg border border-input bg-black/25 pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  placeholder="Ask Sentinel AI about your monitored environment…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={busy}
                />
              </div>
              <Button type="submit" size="lg" disabled={busy || !input.trim()} className="h-10">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CornerDownLeft className="h-4 w-4" />}
                Send
              </Button>
            </form>
          </div>
        </Card>

        <Card className="flex min-h-0 flex-col">
          <CardContent className="flex flex-col gap-2 overflow-y-auto p-3">
            <p className="px-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Suggested queries</p>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => void send(s)}
                disabled={busy}
                className="rounded-lg border border-white/[0.05] bg-white/[0.015] px-3 py-2 text-left text-[11px] leading-snug text-zinc-300 transition-all hover:border-emerald-500/25 hover:bg-emerald-500/[0.04] hover:text-emerald-200 disabled:opacity-50"
              >
                {s}
              </button>
            ))}
            <div className="mt-auto rounded-lg border border-cyan-500/15 bg-cyan-500/[0.03] p-2.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-cyan-300">How it works</p>
              <p className="mt-1 text-[10px] leading-relaxed text-cyan-100/60">
                Tool-based agent: intent parsing → structured DB queries → evidence assembly.
                Runs fully offline with a deterministic local engine; no LLM is required and no
                measurements are ever invented.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}