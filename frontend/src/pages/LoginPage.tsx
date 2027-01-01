import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Zap, Shield, Wrench, Eye, Loader2, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { extractErrorMessage } from "../lib/api-client";

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@pulsequeue.io", password: "Password123!", hint: "Full control + secret rotation", icon: Shield },
  { role: "Operator", email: "operator@pulsequeue.io", password: "Password123!", hint: "Enqueue, pause & replay DLQ", icon: Wrench },
  { role: "Viewer", email: "viewer@pulsequeue.io", password: "Password123!", hint: "Read-only observability", icon: Eye },
] as const;

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const runLogin = async (e: string, p: string) => {
    setError(null);
    setBusy(true);
    try {
      const user = await login(e, p);
      toast.success(`Signed in as ${user.name}`);
      navigate("/overview");
    } catch (err) {
      setError(extractErrorMessage(err, "Unable to sign in"));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (ev: FormEvent) => {
    ev.preventDefault();
    void runLogin(email, password);
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50 dark:bg-slate-950">
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-12 text-white border-r border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
            <Zap className="h-6 w-6" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">PulseQueue</p>
            <p className="text-xs text-emerald-300/80">Distributed Reliability Console</p>
          </div>
        </div>
        <div className="max-w-md space-y-5">
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Ship resilient background jobs and signed webhooks with confidence.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            Idempotent enqueueing, exponential backoff with jitter, HMAC-SHA256 webhook signing,
            latency tracking, and one-step Dead-Letter Queue replay.
          </p>
          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
            <div><p className="text-2xl font-bold">HMAC</p><p className="text-xs text-slate-400">SHA-256 signed</p></div>
            <div><p className="text-2xl font-bold">DLQ</p><p className="text-xs text-slate-400">Bulk replay</p></div>
            <div><p className="text-2xl font-bold">p95</p><p className="text-xs text-slate-400">Live latency</p></div>
          </div>
        </div>
        <p className="text-xs text-slate-500">PulseQueue • Express + TypeScript + MongoDB + Redis + React</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <Zap className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold text-slate-900 dark:text-white">PulseQueue</span>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Sign in</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Use your workspace credentials or choose a demo role.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Demo Access
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {DEMO_ACCOUNTS.map(({ role, email: em, password: pw, hint, icon: Icon }) => (
                <button
                  key={role}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEmail(em);
                    setPassword(pw);
                    void runLogin(em, pw);
                  }}
                  className="flex flex-col items-start rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-left hover:border-emerald-500 dark:hover:border-emerald-500 transition-colors disabled:opacity-60"
                >
                  <Icon className="h-4 w-4 text-emerald-500" />
                  <span className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{role}</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">{hint}</span>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
                {error}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Sign In <ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>

          <p className="text-center text-sm text-slate-500 dark:text-slate-400">
            Need an account?{" "}
            <Link to="/signup" className="font-semibold text-emerald-600 dark:text-emerald-400">
              Create workspace login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

