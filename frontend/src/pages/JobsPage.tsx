import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, RotateCcw, Search, RefreshCw, Eye } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiClient, extractErrorMessage } from "../lib/api-client";
import { formatRelativeTime, JOB_STATUS_STYLES } from "../lib/format";
import type { ApiResponse, JobItem, JobStatus, PaginatedJobs, QueueItem } from "../types/api";
import { Modal, Skeleton } from "../components/ui/Primitives";

export function JobsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const canEdit = user?.role === "admin" || user?.role === "operator";

  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [queues, setQueues] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"" | JobStatus>((params.get("status") as JobStatus) || "");
  const [queueFilter, setQueueFilter] = useState("");
  const [search, setSearch] = useState("");

  const [enqueueOpen, setEnqueueOpen] = useState(false);
  const [form, setForm] = useState({ queueName: "emails", name: "", payload: '{"to":"user@example.com"}', priority: "5", idempotencyKey: "", delayMs: "0" });
  const [inspected, setInspected] = useState<JobItem | null>(null);

  const load = useCallback(async () => {
    try {
      const [jobsRes, qRes] = await Promise.all([
        apiClient.get<ApiResponse<PaginatedJobs>>("/jobs", {
          params: {
            limit: 50,
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(queueFilter ? { queueName: queueFilter } : {}),
            ...(search.trim() ? { search: search.trim() } : {}),
          },
        }),
        apiClient.get<ApiResponse<QueueItem[]>>("/queues"),
      ]);
      setJobs(jobsRes.data.data.items);
      setQueues(qRes.data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, queueFilter, search, toast]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 150);
    return () => clearTimeout(t);
  }, [load]);

  const handleEnqueue = async (e: FormEvent) => {
    e.preventDefault();
    let parsedPayload: Record<string, unknown>;
    try {
      parsedPayload = JSON.parse(form.payload || "{}") as Record<string, unknown>;
    } catch {
      toast.error("Payload must be valid JSON");
      return;
    }
    try {
      const { data } = await apiClient.post<ApiResponse<{ deduplicated: boolean; job: JobItem }>>("/jobs", {
        queueName: form.queueName,
        name: form.name,
        payload: parsedPayload,
        priority: Number(form.priority),
        delayMs: Number(form.delayMs),
        idempotencyKey: form.idempotencyKey.trim() || null,
      });
      toast.success(data.data.deduplicated ? "Idempotent duplicate skipped (existing job returned)" : "Job enqueued");
      setEnqueueOpen(false);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRetry = async (id: string) => {
    try {
      await apiClient.post(`/jobs/${id}/retry`);
      toast.success("Job re-queued for retry");
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleReplayDlq = async () => {
    try {
      const { data } = await apiClient.post<ApiResponse<{ replayed: number }>>("/jobs/dlq/replay", {
        ...(queueFilter ? { queueName: queueFilter } : {}),
        limit: 50,
      });
      toast.success(`Replayed ${data.data.replayed} DLQ job(s)`);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const inspectJob = async (id: string) => {
    try {
      const { data } = await apiClient.get<ApiResponse<JobItem>>(`/jobs/${id}`);
      setInspected(data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Jobs & Dead-Letter Queue</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Enqueue idempotent jobs, inspect attempts, and replay DLQ entries.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => void handleReplayDlq()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-800 px-3.5 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <RotateCcw className="h-4 w-4" />
                Replay DLQ
              </button>
              <button
                type="button"
                onClick={() => setEnqueueOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" />
                Enqueue Job
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search job name or idempotency key..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <select value={queueFilter} onChange={(e) => setQueueFilter(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-sm text-slate-900 dark:text-white">
          <option value="">All Queues</option>
          {queues.map((q) => <option key={q.id} value={q.name}>{q.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "" | JobStatus)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-sm text-slate-900 dark:text-white">
          <option value="">All Statuses</option>
          <option value="queued">Queued</option>
          <option value="active">Active</option>
          <option value="delayed">Delayed</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="dlq">DLQ</option>
        </select>
        <button type="button" onClick={() => void load()} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Refresh jobs">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Job</th>
                  <th className="px-5 py-3 font-semibold">Queue</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-center">Attempts</th>
                  <th className="px-5 py-3 font-semibold text-right">Duration</th>
                  <th className="px-5 py-3 font-semibold">Updated</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{job.name}</p>
                      {job.idempotencyKey && <code className="text-[11px] text-slate-500">{job.idempotencyKey}</code>}
                    </td>
                    <td className="px-5 py-3"><code className="text-xs text-slate-600 dark:text-slate-300">{job.queueName}</code></td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${JOB_STATUS_STYLES[job.status]}`}>{job.status}</span>
                    </td>
                    <td className="px-5 py-3 text-center text-slate-600 dark:text-slate-300">{job.attempts} / {job.maxAttempts}</td>
                    <td className="px-5 py-3 text-right text-slate-600 dark:text-slate-300">{job.durationMs != null ? `${job.durationMs}ms` : "—"}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{formatRelativeTime(job.createdAt)}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={() => void inspectJob(job.id)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Inspect">
                          <Eye className="h-4 w-4" />
                        </button>
                        {canEdit && (job.status === "failed" || job.status === "dlq") && (
                          <button type="button" onClick={() => void handleRetry(job.id)} className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25">
                            Retry
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {jobs.length === 0 && (
                  <tr><td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">No jobs match the current filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={enqueueOpen} onClose={() => setEnqueueOpen(false)} title="Enqueue Background Job" subtitle="Use an idempotency key to prevent duplicate execution.">
        <form onSubmit={handleEnqueue} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500">Queue</label>
              <select value={form.queueName} onChange={(e) => setForm({ ...form, queueName: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white">
                {queues.map((q) => <option key={q.id} value={q.name}>{q.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500">Priority (1–10)</label>
              <input type="number" min={1} max={10} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
            </div>
          </div>
          <input required placeholder="Job name (e.g. send-welcome-email)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Idempotency key (optional)" value={form.idempotencyKey} onChange={(e) => setForm({ ...form, idempotencyKey: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
            <input type="number" min={0} placeholder="Delay (ms)" value={form.delayMs} onChange={(e) => setForm({ ...form, delayMs: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
          </div>
          <div>
            <label className="text-xs text-slate-500">JSON Payload</label>
            <textarea rows={4} value={form.payload} onChange={(e) => setForm({ ...form, payload: e.target.value })} className="w-full font-mono text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-slate-900 dark:text-emerald-300" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEnqueueOpen(false)} className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Enqueue</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(inspected)} onClose={() => setInspected(null)} title={inspected?.name ?? ""} subtitle={`Queue: ${inspected?.queueName} • Status: ${inspected?.status}`} maxWidth="max-w-2xl">
        {inspected && (
          <div className="space-y-4">
            {inspected.lastError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-200 font-mono">
                {inspected.lastError}
              </div>
            )}
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Payload</p>
              <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3 text-xs overflow-x-auto">
                {JSON.stringify(inspected.payload, null, 2)}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-2">Delivery Attempts</p>
              {!inspected.deliveryAttempts?.length ? (
                <p className="text-sm text-slate-500">No webhook delivery attempts recorded.</p>
              ) : (
                <div className="space-y-2">
                  {inspected.deliveryAttempts.map((a) => (
                    <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">Attempt #{a.attemptNumber} — {a.event}</span>
                        <span className={a.success ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-rose-500 font-semibold"}>
                          HTTP {a.statusCode ?? "ERR"} • {a.latencyMs}ms
                        </span>
                      </div>
                      <code className="block truncate text-[11px] text-slate-500">X-PulseQueue-Signature: {a.signatureHeader}</code>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

