import { useEffect, useMemo } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { MODULE_LABELS, riskColor } from "@/lib/utils";
import { RiskBadge } from "@/components/ui/badge";

export interface MapSite {
  id: number;
  name: string;
  module: string;
  latitude?: number | null;
  longitude?: number | null;
  risk_level?: string | null;
  score?: number | null;
  region?: string | null;
}

function FitBounds({ sites }: { sites: MapSite[] }) {
  const map = useMap();
  useEffect(() => {
    const pts = sites.filter((s) => s.latitude != null && s.longitude != null);
    if (!pts.length) return;
    try {
      if (pts.length === 1) {
        map.setView([pts[0].latitude!, pts[0].longitude!], 8);
      } else {
        const bounds = pts.map((p) => [p.latitude!, p.longitude!] as [number, number]);
        map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 });
      }
    } catch {
      /* map not ready */
    }
  }, [sites, map]);
  return null;
}

export function EnvMap({
  sites,
  height = "420px",
  showLegend = true,
  onSelect,
}: {
  sites: MapSite[];
  height?: string;
  showLegend?: boolean;
  onSelect?: (site: MapSite) => void;
}) {
  const valid = useMemo(
    () => sites.filter((s) => s.latitude != null && s.longitude != null),
    [sites],
  );

  return (
    <div className="relative overflow-hidden rounded-xl border border-white/[0.06]" style={{ height }}>
      <MapContainer
        center={[22.5, 79]}
        zoom={4}
        style={{ height: "100%", width: "100%" }}
        attributionControl
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          errorTileUrl=""
        />
        <FitBounds sites={valid} />
        {valid.map((site) => {
          const color = riskColor(site.risk_level);
          const moduleColor =
            site.module === "methane" ? "#fb923c" : site.module === "aqua" ? "#22d3ee" : "#34d399";
          return (
            <CircleMarker
              key={site.id}
              center={[site.latitude!, site.longitude!]}
              radius={site.score != null && site.score >= 60 ? 10 : 7}
              pathOptions={{
                color,
                fillColor: moduleColor,
                fillOpacity: 0.75,
                weight: 2,
              }}
              eventHandlers={{ click: () => onSelect?.(site) }}
            >
              <Popup>
                <div className="min-w-[180px] space-y-1">
                  <p className="font-semibold">{site.name}</p>
                  <p className="opacity-70">{MODULE_LABELS[site.module] || site.module} · {site.region || "Region n/a"}</p>
                  <div className="flex items-center gap-2 pt-1">
                    <RiskBadge level={site.risk_level} />
                    {site.score != null && <span className="font-mono text-[11px]">{site.score.toFixed(1)}/100</span>}
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {showLegend && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-[500] flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-[10px] text-zinc-300 backdrop-blur">
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-orange-400" /> MethaneMap</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-cyan-400" /> AquaTrace</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-400" /> MineRegen</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full border-2 border-rose-400" /> Ring = risk level</span>
        </div>
      )}
    </div>
  );
}