import { useEffect, useRef } from "react";

export interface Surface {
  available: boolean;
  method?: string | null;
  values?: number[][];
  lat_range?: [number, number];
  lon_range?: [number, number];
  message?: string;
  n_samples?: number;
}

function colorFor(t: number): [number, number, number] {
  // 0 -> emerald, 0.5 -> cyan-ish, 1 -> rose
  const stops: Array<[number, [number, number, number]]> = [
    [0, [16, 185, 129]],
    [0.5, [250, 204, 21]],
    [0.75, [251, 146, 60]],
    [1, [244, 63, 94]],
  ];
  const v = Math.min(1, Math.max(0, t));
  for (let i = 1; i < stops.length; i++) {
    const [p0, c0] = stops[i - 1];
    const [p1, c1] = stops[i];
    if (v <= p1) {
      const f = (v - p0) / (p1 - p0 || 1);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

export function InterpolationCanvas({
  surface,
  samples = [],
  height = 260,
}: {
  surface?: Surface | null;
  samples?: Array<{ latitude: number; longitude: number; name?: string }>;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !surface?.available || !surface.values?.length) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rows = surface.values.length;
    const cols = surface.values[0].length;
    const flat = surface.values.flat();
    const min = Math.min(...flat);
    const max = Math.max(...flat);
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // grid row 0 = southernmost lat; canvas y=0 is top -> flip
        const value = surface.values[rows - 1 - r][c];
        const t = max === min ? 0.5 : (value - min) / (max - min);
        const [rr, gg, bb] = colorFor(t);
        ctx.fillStyle = `rgb(${rr} ${gg} ${bb} / 0.55)`;
        ctx.fillRect(c * cw, r * ch, Math.ceil(cw) + 1, Math.ceil(ch) + 1);
      }
    }
    // Overlay sample points
    if (samples.length && surface.lat_range && surface.lon_range) {
      const [lat0, lat1] = surface.lat_range;
      const [lon0, lon1] = surface.lon_range;
      for (const s of samples) {
        const x = ((s.longitude - lon0) / (lon1 - lon0)) * w;
        const y = h - ((s.latitude - lat0) / (lat1 - lat0)) * h;
        if (x < 0 || x > w || y < 0 || y > h) continue;
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = "#e2fdf4";
        ctx.strokeStyle = "#064e3b";
        ctx.lineWidth = 1.5;
        ctx.fill();
        ctx.stroke();
      }
    }
  }, [surface, samples]);

  if (!surface) return null;
  if (!surface.available) {
    return (
      <div className="flex h-[160px] items-center justify-center rounded-lg border border-dashed border-border px-6 text-center text-[11px] text-muted-foreground">
        {surface.message || "Interpolation unavailable."}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-lg border border-white/[0.06]" style={{ height }}>
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%" }} />
        <div className="pointer-events-none absolute left-2 top-2 rounded-md border border-white/10 bg-black/50 px-2 py-1 text-[9px] uppercase tracking-wider text-zinc-300 backdrop-blur">
          {surface.method} · {surface.n_samples} samples
        </div>
        <div className="pointer-events-none absolute bottom-2 right-2 flex items-center gap-1.5 rounded-md border border-white/10 bg-black/50 px-2 py-1 text-[9px] text-zinc-300 backdrop-blur">
          <span className="h-1.5 w-8 rounded-full bg-gradient-to-r from-emerald-500 via-yellow-400 to-rose-500" />
          risk low → high
        </div>
      </div>
      <p className="text-[10px] leading-relaxed text-muted-foreground">{surface.message}</p>
    </div>
  );
}