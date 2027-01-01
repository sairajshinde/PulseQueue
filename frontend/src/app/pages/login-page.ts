import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';
import { extractErrorMessage } from '../core/utils';

@Component({
  selector: 'app-login-page',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="min-h-screen grid lg:grid-cols-2 bg-slate-50 dark:bg-slate-950">
      <div class="hidden lg:flex flex-col justify-between bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-12 text-white border-r border-slate-800">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
            <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
          </div>
          <div>
            <p class="text-lg font-bold tracking-tight">PulseQueue</p>
            <p class="text-xs text-emerald-300/80">Distributed Reliability Console</p>
          </div>
        </div>
        <div class="max-w-md space-y-5">
          <h1 class="text-4xl font-bold leading-tight tracking-tight">
            Ship resilient background jobs and signed webhooks with confidence.
          </h1>
          <p class="text-slate-300 text-base leading-relaxed">
            Idempotent enqueueing, exponential backoff with jitter, HMAC-SHA256 webhook signing,
            latency tracking, and one-step Dead-Letter Queue replay.
          </p>
          <div class="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
            <div><p class="text-2xl font-bold">HMAC</p><p class="text-xs text-slate-400">SHA-256 signed</p></div>
            <div><p class="text-2xl font-bold">DLQ</p><p class="text-xs text-slate-400">Bulk replay</p></div>
            <div><p class="text-2xl font-bold">p95</p><p class="text-xs text-slate-400">Live latency</p></div>
          </div>
        </div>
        <p class="text-xs text-slate-500">PulseQueue • Angular 22 + Express + TypeScript + MongoDB + Redis</p>
      </div>

      <div class="flex items-center justify-center p-6 sm:p-10">
        <div class="w-full max-w-md space-y-6">
          <div class="lg:hidden flex items-center gap-2.5">
            <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
            </div>
            <span class="text-lg font-bold text-slate-900 dark:text-white">PulseQueue</span>
          </div>

          <div>
            <h2 class="text-2xl font-bold text-slate-900 dark:text-white">Sign in</h2>
            <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Use your workspace credentials or choose a demo role.
            </p>
          </div>

          <div class="space-y-2.5">
            <p class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Demo Access</p>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              @for (acct of demoAccounts; track acct.role) {
                <button
                  type="button"
                  [disabled]="busy()"
                  (click)="demoLogin(acct.email, acct.password)"
                  class="flex flex-col items-start rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-left hover:border-emerald-500 dark:hover:border-emerald-500 transition-colors disabled:opacity-60"
                >
                  <span class="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{{ acct.role }}</span>
                  <span class="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-1">{{ acct.hint }}</span>
                </button>
              }
            </div>
          </div>

          <form (ngSubmit)="submit()" class="space-y-4">
            @if (error(); as err) {
              <div class="rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
                {{ err }}
              </div>
            }
            <div>
              <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <input
                name="email"
                type="email"
                required
                [(ngModel)]="email"
                class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Password</label>
              <input
                name="password"
                type="password"
                required
                [(ngModel)]="password"
                class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              [disabled]="busy()"
              class="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {{ busy() ? 'Signing in...' : 'Sign In →' }}
            </button>
          </form>

          <p class="text-center text-sm text-slate-500 dark:text-slate-400">
            Need an account?
            <a routerLink="/signup" class="font-semibold text-emerald-600 dark:text-emerald-400">Create workspace login</a>
          </p>
        </div>
      </div>
    </div>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  email = '';
  password = '';
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  readonly demoAccounts = [
    { role: 'Admin', email: 'admin@pulsequeue.io', password: 'Password123!', hint: 'Full control + secret rotation' },
    { role: 'Operator', email: 'operator@pulsequeue.io', password: 'Password123!', hint: 'Enqueue, pause & replay DLQ' },
    { role: 'Viewer', email: 'viewer@pulsequeue.io', password: 'Password123!', hint: 'Read-only observability' },
  ];

  demoLogin(em: string, pw: string): void {
    this.email = em;
    this.password = pw;
    void this.submit();
  }

  async submit(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      const user = await this.auth.login(this.email, this.password);
      this.toast.success(`Signed in as ${user.name}`);
      void this.router.navigate(['/overview']);
    } catch (err) {
      this.error.set(extractErrorMessage(err, 'Unable to sign in'));
    } finally {
      this.busy.set(false);
    }
  }
}
