import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

type Kind = "success" | "error" | "info";
interface Toast { id: number; kind: Kind; message: string; }

const ToastContext = createContext<{
  success: (m: string) => void;
  error: (m: string) => void;
  info: (m: string) => void;
} | undefined>(undefined);

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setItems((p) => p.filter((x) => x.id !== id)), []);
  const push = useCallback((message: string, kind: Kind) => {
    const id = nextId++;
    setItems((p) => [...p, { id, kind, message }]);
    setTimeout(() => dismiss(id), 4000);
  }, [dismiss]);

  return (
    <ToastContext.Provider
      value={{
        success: (m) => push(m, "success"),
        error: (m) => push(m, "error"),
        info: (m) => push(m, "info"),
      }}
    >
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none">
        {items.map((t) => {
          const Icon = t.kind === "success" ? CheckCircle2 : t.kind === "error" ? AlertCircle : Info;
          const border =
            t.kind === "success"
              ? "border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400"
              : t.kind === "error"
                ? "border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400"
                : "border-cyan-300 dark:border-cyan-800 text-cyan-600 dark:text-cyan-400";
          return (
            <div key={t.id} className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-white dark:bg-slate-900 p-3.5 shadow-lg ${border}`}>
              <Icon className="h-4.5 w-4.5 mt-0.5 shrink-0" />
              <span className="text-sm text-slate-800 dark:text-slate-100 flex-1">{t.message}</span>
              <button type="button" onClick={() => dismiss(t.id)} className="text-slate-400 hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

