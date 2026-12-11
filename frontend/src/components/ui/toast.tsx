import * as React from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
}

interface ToastContextValue {
  toast: (kind: ToastKind, title: string, description?: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const counter = React.useRef(0);

  const toast = React.useCallback((kind: ToastKind, title: string, description?: string) => {
    const id = ++counter.current;
    setItems((prev) => [...prev, { id, kind, title, description }]);
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {createPortal(
        <div className="fixed bottom-5 right-5 z-[1100] flex w-80 flex-col gap-2">
          {items.map((t) => (
            <div
              key={t.id}
              className={cn(
                "animate-fade-in rounded-lg border bg-[#0b1210]/95 p-3 shadow-2xl backdrop-blur",
                t.kind === "success" && "border-emerald-500/30",
                t.kind === "error" && "border-rose-500/30",
                t.kind === "info" && "border-cyan-500/30",
              )}
            >
              <div className="flex items-start gap-2">
                {t.kind === "success" && <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400" />}
                {t.kind === "error" && <XCircle className="mt-0.5 h-4 w-4 text-rose-400" />}
                {t.kind === "info" && <Info className="mt-0.5 h-4 w-4 text-cyan-400" />}
                <div>
                  <p className="text-xs font-semibold text-foreground">{t.title}</p>
                  {t.description && <p className="mt-0.5 text-[11px] text-muted-foreground">{t.description}</p>}
                </div>
              </div>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}