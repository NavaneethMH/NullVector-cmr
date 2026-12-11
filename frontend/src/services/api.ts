import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export const http = axios.create({ baseURL: API_BASE, timeout: 120000 });

http.interceptors.response.use(
  (res) => res,
  (error) => {
    const detail = error?.response?.data?.detail;
    if (detail) error.message = typeof detail === "string" ? detail : JSON.stringify(detail);
    return Promise.reject(error);
  },
);

// ------------------------------------------------------------------ types
export interface Site {
  id: number;
  name: string;
  module: "methane" | "aqua" | "mine";
  region?: string | null;
  status: string;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface RiskFactor {
  factor?: string;
  feature?: string;
  label?: string;
  value?: number | null;
  weight?: number;
  importance?: number;
  contribution?: number;
  explanation?: string;
}

export interface HighRiskLocation {
  site_id: number;
  name: string;
  module: string;
  risk_level: string;
  score: number;
  region?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  assessed_at?: string | null;
}

export interface CommandCenterOverview {
  generated_at: string;
  total_sites: number;
  overall_risk_index: number;
  risk_distribution: Record<string, number>;
  module_summary: Record<
    string,
    { label: string; sites: number; avg_risk: number; critical: number; high: number }
  >;
  high_risk_locations: HighRiskLocation[];
  active_recommendations: number;
  recent_events: Array<{
    site_id: number;
    site_name: string;
    parameter: string;
    value: number;
    unit?: string | null;
    observed_at?: string | null;
    is_simulated: boolean;
    source?: string | null;
  }>;
  data_note: string;
}

export interface Hotspot {
  site_id: number;
  site_name: string;
  module: string;
  latitude?: number | null;
  longitude?: number | null;
  risk_level: string;
  score: number;
  reason: string;
}

export interface MethaneSite {
  site_id: number;
  name: string;
  region?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  operator?: string | null;
  area_hectares?: number | null;
  has_gas_collection?: boolean | null;
  cover_type?: string | null;
  risk_level?: string | null;
  risk_score?: number | null;
  confidence?: number | null;
  assessed_at?: string | null;
}

export interface AquaSite {
  site_id: number;
  name: string;
  region?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  well_name?: string | null;
  aquifer_type?: string | null;
  depth_meters?: number | null;
  risk_level?: string | null;
  risk_score?: number | null;
  confidence?: number | null;
  latest_parameters?: Record<string, number>;
}

export interface MineSite {
  site_id: number;
  name: string;
  region?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  commodity?: string | null;
  mining_type?: string | null;
  site_status?: string | null;
  ndvi?: number | null;
  ndwi?: number | null;
  risk_level?: string | null;
  priority_score?: number | null;
  confidence?: number | null;
}

export interface ModelMetrics {
  model: string;
  version: string;
  metrics: Record<string, string | number | string[]>;
  note: string;
}

export interface AnalyzeResult {
  site_id: number;
  risk_score?: number;
  priority_score?: number;
  risk_level?: string;
  priority_level?: string;
  confidence: number;
  model_version: string;
  evidence_date?: string | null;
  note?: string;
  [key: string]: unknown;
}

export interface AIQueryResult {
  answer: string;
  intent: string;
  module?: string | null;
  tool_calls: Array<{ tool: string; args: Record<string, unknown>; result_summary?: string | null }>;
  evidence: Array<{ label: string; value: string; source?: string | null; observed_at?: string | null }>;
  recommendations: string[];
  sites: Array<Record<string, unknown>>;
  limitations: string[];
  llm_used: boolean;
  fallback_engine: string;
}

export interface SelectedIntervention {
  intervention_id: number;
  site_id: number;
  site_name: string;
  module: string;
  intervention_type: string;
  cost: number;
  benefit_score: number;
  feasibility: number;
  urgency: number;
  selection_reason: string;
}

export interface OptimizeResult {
  run_id?: number | null;
  budget: number;
  total_cost: number;
  remaining_budget: number;
  expected_benefit_score: number;
  selected: SelectedIntervention[];
  unselected: SelectedIntervention[];
  explanation: string;
  solver_status: string;
  is_estimate: boolean;
}

export interface ReportRecord {
  id: number;
  title: string;
  format: "html" | "csv" | "pdf";
  report_type: string;
  site_id?: number | null;
  generated_at?: string | null;
  download_url: string;
}

export interface DataSource {
  id: string;
  name: string;
  type: string;
  provider: string;
  modules: string[];
  status: string;
  resolution: string;
  license: string;
  attribution: string;
  note: string;
}

// ------------------------------------------------------------------ endpoints
export const api = {
  health: () => http.get<{ status: string; database: string; demo_mode: boolean }>("/health").then((r) => r.data),

  sites: (params?: Record<string, string | number>) =>
    http.get<Site[]>("/sites", { params }).then((r) => r.data),
  regions: () => http.get<string[]>("/sites/regions").then((r) => r.data),
  createSite: (payload: Partial<Site>) => http.post<Site>("/sites", payload).then((r) => r.data),
  updateSite: (id: number, payload: Partial<Site>) => http.patch<Site>(`/sites/${id}`, payload).then((r) => r.data),
  deleteSite: (id: number) => http.delete(`/sites/${id}`),

  overview: () => http.get<CommandCenterOverview>("/command-center/overview").then((r) => r.data),
  hotspots: (params?: Record<string, string | number>) =>
    http.get<Hotspot[]>("/command-center/hotspots", { params }).then((r) => r.data),

  methaneSites: () => http.get<MethaneSite[]>("/methane/landfills").then((r) => r.data),
  methaneMetrics: () => http.get<ModelMetrics>("/methane/model-metrics").then((r) => r.data),
  methaneSite: (id: number) => http.get<Record<string, unknown>>(`/methane/sites/${id}`).then((r) => r.data),
  methaneAnalyze: (id: number) => http.post<AnalyzeResult>(`/methane/sites/${id}/analyze`).then((r) => r.data),

  aquaSites: () => http.get<AquaSite[]>("/aqua/wells").then((r) => r.data),
  aquaMetrics: () => http.get<ModelMetrics>("/aqua/model-metrics").then((r) => r.data),
  aquaSite: (id: number) => http.get<Record<string, unknown>>(`/aqua/sites/${id}`).then((r) => r.data),
  aquaAnalyze: (id: number) => http.post<AnalyzeResult>(`/aqua/sites/${id}/analyze`).then((r) => r.data),
  aquaInterpolation: () => http.get<Record<string, unknown>>("/aqua/interpolation").then((r) => r.data),

  mineSites: () => http.get<MineSite[]>("/mine/mines").then((r) => r.data),
  mineMetrics: () => http.get<ModelMetrics>("/mine/model-metrics").then((r) => r.data),
  mineSite: (id: number) => http.get<Record<string, unknown>>(`/mine/sites/${id}`).then((r) => r.data),
  mineAnalyze: (id: number) => http.post<AnalyzeResult>(`/mine/sites/${id}/analyze`).then((r) => r.data),

  aiQuery: (query: string, module?: string) =>
    http.post<AIQueryResult>("/sentinel-ai/query", { query, module }).then((r) => r.data),
  aiTools: () => http.get<Record<string, unknown>>("/sentinel-ai/tools").then((r) => r.data),

  optimize: (payload: Record<string, unknown>) =>
    http.post<OptimizeResult>("/optimizer/run", payload).then((r) => r.data),
  budgetCurve: () =>
    http
      .get<Array<{ budget: number; benefit: number; selected: number }>>("/optimizer/curve")
      .then((r) => r.data),
  whatIf: (payload: Record<string, unknown>) =>
    http.post<Record<string, unknown>>("/optimizer/what-if", payload).then((r) => r.data),
  optimizeRuns: () => http.get<Array<Record<string, unknown>>>("/optimizer/runs").then((r) => r.data),

  reports: () => http.get<ReportRecord[]>("/reports").then((r) => r.data),
  generateReport: (payload: { site_id?: number | null; title?: string; format: "html" | "csv" | "pdf" }) =>
    http.post<ReportRecord & { summary: string; media_type: string }>("/reports/generate", payload).then((r) => r.data),

  dataSources: () => http.get<DataSource[]>("/data-sources").then((r) => r.data),
  datasets: () => http.get<Array<Record<string, unknown>>>("/data-sources/datasets").then((r) => r.data),
};

export function reportDownloadUrl(report: ReportRecord): string {
  return `${API_BASE}${report.download_url.replace("/api/v1", "")}`;
}