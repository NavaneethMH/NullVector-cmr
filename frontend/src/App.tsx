import { Route, Routes } from "react-router-dom";
import { AppShell } from "./layouts/AppShell";
import CommandCenter from "./pages/CommandCenter";
import MethaneMap from "./pages/MethaneMap";
import AquaTrace from "./pages/AquaTrace";
import MineRegen from "./pages/MineRegen";
import SentinelAIPage from "./pages/SentinelAI";
import Optimizer from "./pages/Optimizer";
import Reports from "./pages/Reports";
import DataSources from "./pages/DataSources";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<CommandCenter />} />
        <Route path="/methane" element={<MethaneMap />} />
        <Route path="/aqua" element={<AquaTrace />} />
        <Route path="/mine" element={<MineRegen />} />
        <Route path="/sentinel-ai" element={<SentinelAIPage />} />
        <Route path="/optimizer" element={<Optimizer />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/data-sources" element={<DataSources />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}