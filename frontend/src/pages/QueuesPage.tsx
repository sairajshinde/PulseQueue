import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Pause, Play, Layers } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiClient, extractErrorMessage } from "../lib/api-client";
import type { ApiResponse, QueueItem } from "../types/api";
import { Modal, Skeleton } from "../components/ui/Primitives";

export function QueuesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canEdit = user?.role === "admin" || user?.role === "operator";

  const [queues, setQueues] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", concurrency: "5", maxRetries: "3", backoffMs: "5000", rateLimitPerSec: "50" });

  const load = useCallback(async () => {
    try {
      const { data } = await apiClient.get<ApiResponse<QueueItem[]>>("/queues");
      setQueues(data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const togglePause = async (q: QueueItem) => {
    try {
      await apiClient.patch(`/queues/${q.id}`, { isPaused: !q.isPaused });
      toast.success(`Queue "${q.name}" ${q.isPaused ? "resumed" : "paused"}`);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post("/queues", {
        name: form.name.toLowerCase(),
        description: form.description,
        concurrency: Number(form.concurrency),
        maxRetries: Number(form.maxRetries),
        backoffMs: Number(form.backoffMs),
        rateLimitPerSec: Number(form.rateLimitPerSec),
      });
      toast.success(`Queue "${form.name}" created`);
      setOpen(false);
      setForm({ name: "", description: "", concurrency: "5", maxRetries: "3", backoffMs: "5000", rateLimitPerSec: "50" });
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Queues</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Concurrency limits, exponential backoff policies, and pause controls.</p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            New Queue
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {queues.map((q) => (
            <div key={q.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-500">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <code className="text-base font-bold text-slate-900 dark:text-white">{q.name}</code>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${q.isPaused ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"}`}>
                        {q.isPaused ? "Paused" : "Running"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{q.description || "Background task queue"}</p>
                  </div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void togglePause(q)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {q.isPaused ? <><Play className="h-3.5 w-3.5" /> Resume</> : <><Pause className="h-3.5 w-3.5" /> Pause</>}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: "Queued", val: q.counts.queued + q.counts.delayed, cls: "text-slate-700 dark:text-slate-200" },
                  { label: "Active", val: q.counts.active, cls: "text-cyan-600 dark:text-cyan-400" },
                  { label: "Done", val: q.counts.completed, cls: "text-emerald-600 dark:text-emerald-400" },
                  { label: "DLQ", val: q.counts.dlq, cls: "text-rose-600 dark:text-rose-400" },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 py-2">
                    <p className={`text-lg font-bold ${m.cls}`}>{m.val}</p>
                    <p className="text-[11px] text-slate-500">{m.label}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span>Concurrency: <strong>{q.concurrency}</strong></span>
                <span>Retries: <strong>{q.maxRetries}</strong></span>
                <span>Backoff: <strong>{q.backoffMs}ms</strong></span>
                <span>Rate: <strong>{q.rateLimitPerSec}/s</strong></span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Queue" subtitle="Define worker concurrency and retry backoff.">
        <form onSubmit={handleCreate} className="space-y-4">
          <input required pattern="[a-z0-9-]+" placeholder="Queue name (e.g. notifications)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value.toLowerCase() })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
          <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-slate-500">Concurrency</label><input type="number" min={1} max={100} value={form.concurrency} onChange={(e) => setForm({ ...form, concurrency: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" /></div>
            <div><label className="text-xs text-slate-500">Max Retries</label><input type="number" min={0} max={10} value={form.maxRetries} onChange={(e) => setForm({ ...form, maxRetries: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" /></div>
            <div><label className="text-xs text-slate-500">Backoff Base (ms)</label><input type="number" min={500} value={form.backoffMs} onChange={(e) => setForm({ ...form, backoffMs: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" /></div>
            <div><label className="text-xs text-slate-500">Rate Limit / sec</label><input type="number" min={1} value={form.rateLimitPerSec} onChange={(e) => setForm({ ...form, rateLimitPerSec: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" /></div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Create Queue</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

