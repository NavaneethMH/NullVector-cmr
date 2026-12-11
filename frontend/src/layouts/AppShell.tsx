import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Bot,
  Database,
  Droplets,
  FileBarChart2,
  Fuel,
  LayoutDashboard,
  Menu,
  Mountain,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";

const NAV_GROUPS = [
  {
    label: "Intelligence",
    items: [{ to: "/", label: "Command Center", icon: LayoutDashboard }],
  },
  {
    label: "Environmental Modules",
    items: [
      { to: "/methane", label: "MethaneMap", icon: Fuel },
      { to: "/aqua", label: "AquaTrace", icon: Droplets },
      { to: "/mine", label: "MineRegen", icon: Mountain },
    ],
  },
  {
    label: "AI & Planning",
    items: [
      { to: "/sentinel-ai", label: "Sentinel AI", icon: Bot },
      { to: "/optimizer", label: "Intervention Optimizer", icon: SlidersHorizontal },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/reports", label: "Reports & Analytics", icon: FileBarChart2 },
      { to: "/data-sources", label: "Data Sources", icon: Database },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  "/": "Command Center",
  "/methane": "MethaneMap",
  "/aqua": "AquaTrace",
  "/mine": "MineRegen",
  "/sentinel-ai": "Sentinel AI",
  "/optimizer": "Intervention Optimizer",
  "/reports": "Reports & Analytics",
  "/data-sources": "Data Sources",
  "/settings": "Settings",
};

function BrandMark() {
  return (
    <div className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-gradient-to-br from-emerald-500/20 to-cyan-500/10 shadow-glow">
      <ShieldCheck className="h-5 w-5 text-emerald-400" />
      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
    </div>
  );
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let mounted = true;
    api
      .health()
      .then(() => mounted && setApiOnline(true))
      .catch(() => mounted && setApiOnline(false));
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="flex h-full min-h-screen">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/[0.05] bg-[#080d0b]/95 backdrop-blur-xl transition-transform duration-300 lg:static lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center gap-3 px-5 py-5">
          <BrandMark />
          <div>
            <p className="font-display text-base font-semibold tracking-tight">
              Terra<span className="text-emerald-400">Sentinel</span>
            </p>
            <p className="text-[9px] uppercase tracking-[0.22em] text-muted-foreground">Detect · Predict · Protect</p>
          </div>
          <button className="ml-auto text-muted-foreground lg:hidden" onClick={() => setMobileOpen(false)}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-6">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-3 pb-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/70">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    className={({ isActive }) =>
                      cn(
                        "group relative flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium text-muted-foreground transition-all hover:bg-white/[0.04] hover:text-foreground",
                        isActive &&
                          "bg-emerald-500/[0.08] text-emerald-300 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.15)]",
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                        )}
                        <item.icon className={cn("h-4 w-4", isActive ? "text-emerald-400" : "text-muted-foreground group-hover:text-foreground")} />
                        {item.label}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/[0.05] px-5 py-4">
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                apiOnline === null
                  ? "bg-yellow-400 animate-pulse-soft"
                  : apiOnline
                    ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]"
                    : "bg-rose-400",
              )}
            />
            API {apiOnline === null ? "checking…" : apiOnline ? "connected" : "offline"}
            <span className="ml-auto rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-300">
              Demo data
            </span>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/[0.05] bg-background/80 px-4 backdrop-blur-xl lg:px-6">
          <button className="text-muted-foreground lg:hidden" onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-sm font-semibold tracking-tight">
              {PAGE_TITLES[location.pathname] || "TerraSentinel"}
            </span>
            <span className="hidden text-[10px] text-muted-foreground sm:inline">/ Environmental intelligence</span>
          </div>
          <div className="ml-auto flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="hidden rounded-md border border-white/[0.06] bg-white/[0.02] px-2 py-1 font-mono sm:inline">
              {new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
            </span>
            <span className="flex items-center gap-1.5 rounded-md border border-emerald-500/20 bg-emerald-500/[0.06] px-2 py-1">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-emerald-400" />
              Demo mode
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 lg:px-6 lg:py-6">
          <div className="mx-auto max-w-[1400px] animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}