import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Send, RotateCw, Trash2, Copy, Webhook } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiClient, extractErrorMessage } from "../lib/api-client";
import { formatRelativeTime } from "../lib/format";
import type { ApiResponse, WebhookEndpoint } from "../types/api";
import { Modal, Skeleton } from "../components/ui/Primitives";

export function WebhooksPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canEdit = user?.role === "admin" || user?.role === "operator";
  const isAdmin = user?.role === "admin";

  const [hooks, setHooks] = useState<WebhookEndpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", url: "", events: "job.completed,job.dlq" });

  const load = useCallback(async () => {
    try {
      const { data } = await apiClient.get<ApiResponse<WebhookEndpoint[]>>("/webhooks");
      setHooks(data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post("/webhooks", {
        name: form.name,
        url: form.url,
        events: form.events.split(",").map((s) => s.trim()).filter(Boolean),
      });
      toast.success("Webhook endpoint registered with HMAC secret");
      setOpen(false);
      setForm({ name: "", url: "", events: "job.completed,job.dlq" });
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const sendPing = async (h: WebhookEndpoint) => {
    try {
      const { data } = await apiClient.post<ApiResponse<{ success: boolean; statusCode: number | null; latencyMs: number; error: string | null }>>(`/webhooks/${h.id}/ping`);
      if (data.data.success) toast.success(`Delivered HTTP ${data.data.statusCode} in ${data.data.latencyMs}ms`);
      else toast.error(`Delivery failed: ${data.data.error || `HTTP ${data.data.statusCode}`}`);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const rotateSecret = async (h: WebhookEndpoint) => {
    try {
      await apiClient.post(`/webhooks/${h.id}/rotate-secret`);
      toast.success("Signing secret rotated");
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const remove = async (h: WebhookEndpoint) => {
    if (!window.confirm(`Delete webhook "${h.name}"?`)) return;
    try {
      await apiClient.delete(`/webhooks/${h.id}`);
      toast.success("Webhook deleted");
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Webhook Endpoints</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">HMAC-SHA256 signed outbound notifications with secret rotation and test pings.</p>
        </div>
        {canEdit && (
          <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400">
            <Plus className="h-4 w-4" />
            Add Endpoint
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
      ) : (
        <div className="space-y-4">
          {hooks.map((h) => (
            <div key={h.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-500">
                    <Webhook className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-900 dark:text-white">{h.name}</h3>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${h.isActive ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"}`}>
                        {h.isActive ? "Active" : "Disabled"}
                      </span>
                    </div>
                    <code className="text-xs text-slate-500 dark:text-slate-400 break-all">{h.url}</code>
                  </div>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => void sendPing(h)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Send className="h-3.5 w-3.5" /> Test Ping
                    </button>
                    {isAdmin && (
                      <>
                        <button type="button" onClick={() => void rotateSecret(h)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Rotate secret">
                          <RotateCw className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => void remove(h)} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50" title="Delete">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {h.events.map((ev) => (
                    <code key={ev} className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-300">{ev}</code>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-slate-500">
                  <span>Last: {formatRelativeTime(h.lastDeliveryAt)} {h.lastStatus ? `(HTTP ${h.lastStatus})` : ""}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(h.secret);
                      toast.info("Signing secret copied");
                    }}
                    className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold"
                  >
                    <Copy className="h-3 w-3" /> Copy Secret
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Webhook Endpoint" subtitle="An HMAC-SHA256 signing secret is generated automatically.">
        <form onSubmit={handleCreate} className="space-y-4">
          <input required placeholder="Endpoint name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
          <input type="url" required placeholder="https://api.example.com/webhooks/pulsequeue" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
          <input required placeholder="Events (comma separated)" value={form.events} onChange={(e) => setForm({ ...form, events: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Save Endpoint</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

