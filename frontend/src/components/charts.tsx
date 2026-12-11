import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const tooltipStyle = {
  backgroundColor: "#0b1210",
  border: "1px solid rgba(16,185,129,0.25)",
  borderRadius: 8,
  fontSize: 11,
  color: "#e2e8f0",
};

export function RiskDistribution({ distribution }: { distribution: Record<string, number> }) {
  const colors: Record<string, string> = {
    critical: "#f43f5e",
    high: "#fb923c",
    medium: "#facc15",
    low: "#34d399",
    unassessed: "#64748b",
  };
  const data = Object.entries(distribution)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value, fill: colors[name] || "#64748b" }));
  return (
    <ResponsiveContainer width="100%" height={190}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={3} strokeWidth={0}>
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.fill} />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend
          wrapperStyle={{ fontSize: 10, textTransform: "capitalize" }}
          formatter={(value) => <span style={{ color: "#94a3b8" }}>{value}</span>}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function ModuleBenchmark({ summary }: { summary: Record<string, { avg_risk: number; label: string }> }) {
  const data = Object.entries(summary).map(([key, v]) => ({
    module: v.label || key,
    risk: v.avg_risk,
  }));
  return (
    <ResponsiveContainer width="100%" height={190}>
      <RadarChart data={data} outerRadius={70}>
        <PolarGrid stroke="rgba(255,255,255,0.08)" />
        <PolarAngleAxis dataKey="module" tick={{ fill: "#94a3b8", fontSize: 10 }} />
        <Radar dataKey="risk" stroke="#10b981" fill="#10b981" fillOpacity={0.25} strokeWidth={2} />
        <Tooltip contentStyle={tooltipStyle} />
      </RadarChart>
    </ResponsiveContainer>
  );
}

export function TrendArea({
  data,
  xKey = "date",
  yKey = "value",
  color = "#10b981",
  unit,
  height = 180,
}: {
  data: Array<Record<string, unknown>>;
  xKey?: string;
  yKey?: string;
  color?: string;
  unit?: string;
  height?: number;
}) {
  const gradientId = `grad-${yKey}-${color.replace("#", "")}`;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
        <XAxis dataKey={xKey} tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} width={44} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(v) => [`${typeof v === "number" ? v.toFixed(3) : v}${unit ? ` ${unit}` : ""}`, yKey]}
        />
        <Area type="monotone" dataKey={yKey} stroke={color} strokeWidth={2} fill={`url(#${gradientId})`} dot={{ r: 2.5, fill: color }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function HorizontalBars({
  data,
  xKey,
  yKey,
  colors,
  height = 220,
  unit,
}: {
  data: Array<Record<string, unknown>>;
  xKey: string;
  yKey: string;
  colors?: string[];
  height?: number;
  unit?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
        <XAxis type="number" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey={yKey} tick={{ fill: "#94a3b8", fontSize: 10 }} axisLine={false} tickLine={false} width={110} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}${unit ? ` ${unit}` : ""}`, xKey]} />
        <Bar dataKey={xKey} radius={[0, 4, 4, 0]} barSize={12}>
          {data.map((_, i) => (
            <Cell key={i} fill={colors?.[i % (colors?.length || 1)] || "#10b981"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BudgetCurve({
  data,
  height = 220,
}: {
  data: Array<{ budget: number; benefit: number }>;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 5, right: 10, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="budgetGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
        <XAxis dataKey="budget" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false}
          tickFormatter={(v: number) => `₹${(v / 100000).toFixed(0)}L`} />
        <YAxis tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} width={44} />
        <Tooltip
          contentStyle={tooltipStyle}
          labelFormatter={(v) => `Budget: ₹${(Number(v) / 100000).toFixed(1)} L`}
          formatter={(v) => [`${Number(v).toFixed(1)} benefit points`, "Expected benefit"]}
        />
        <Area type="monotone" dataKey="benefit" stroke="#22d3ee" strokeWidth={2} fill="url(#budgetGrad)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}