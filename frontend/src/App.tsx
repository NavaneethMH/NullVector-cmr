import { lazy, ReactNode, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { AppShell } from "./layouts/AppShell";

// Route-level code splitting: each module page loads on demand.
const CommandCenter = lazy(() => import("./pages/CommandCenter"));
const MethaneMap = lazy(() => import("./pages/MethaneMap"));
const AquaTrace = lazy(() => import("./pages/AquaTrace"));
const MineRegen = lazy(() => import("./pages/MineRegen"));
const SentinelAIPage = lazy(() => import("./pages/SentinelAI"));
const Optimizer = lazy(() => import("./pages/Optimizer"));
const Reports = lazy(() => import("./pages/Reports"));
const DataSources = lazy(() => import("./pages/DataSources"));
const Settings = lazy(() => import("./pages/Settings"));
const NotFound = lazy(() => import("./pages/NotFound"));

function PageFallback() {
  return (
    <div className="flex h-72 flex-col items-center justify-center gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-500/30 border-t-emerald-400" />
      <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Loading module…</p>
    </div>
  );
}

function withSuspense(element: ReactNode) {
  return <Suspense fallback={<PageFallback />}>{element}</Suspense>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={withSuspense(<CommandCenter />)} />
        <Route path="/methane" element={withSuspense(<MethaneMap />)} />
        <Route path="/aqua" element={withSuspense(<AquaTrace />)} />
        <Route path="/mine" element={withSuspense(<MineRegen />)} />
        <Route path="/sentinel-ai" element={withSuspense(<SentinelAIPage />)} />
        <Route path="/optimizer" element={withSuspense(<Optimizer />)} />
        <Route path="/reports" element={withSuspense(<Reports />)} />
        <Route path="/data-sources" element={withSuspense(<DataSources />)} />
        <Route path="/settings" element={withSuspense(<Settings />)} />
        <Route path="*" element={withSuspense(<NotFound />)} />
      </Route>
    </Routes>
  );
}