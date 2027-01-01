import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';
import { extractErrorMessage } from '../core/utils';

@Component({
  selector: 'app-signup-page',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
      <div class="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-5">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
          </div>
          <span class="text-lg font-bold text-slate-900 dark:text-white">PulseQueue</span>
        </div>
        <h1 class="text-xl font-bold text-slate-900 dark:text-white">Create account</h1>
        <form (ngSubmit)="submit()" class="space-y-3.5">
          @if (error(); as err) {
            <div class="rounded-xl bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-200">{{ err }}</div>
          }
          <input name="name" required placeholder="Full name" [(ngModel)]="name" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white" />
          <input name="email" type="email" required placeholder="Work email" [(ngModel)]="email" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white" />
          <input name="password" type="password" minlength="6" required placeholder="Password (min 6 chars)" [(ngModel)]="password" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white" />
          <div class="grid grid-cols-2 gap-3">
            <input name="team" placeholder="Team" [(ngModel)]="team" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white" />
            <select name="role" [(ngModel)]="role" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white">
              <option value="operator">Operator</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>
          <button type="submit" [disabled]="busy()" class="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60">
            {{ busy() ? 'Creating...' : 'Create Account' }}
          </button>
        </form>
        <p class="text-center text-sm text-slate-500">
          Already have an account? <a routerLink="/login" class="text-emerald-600 dark:text-emerald-400 font-semibold">Sign in</a>
        </p>
      </div>
    </div>
  `,
})
export class SignupPage {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  name = '';
  email = '';
  password = '';
  team = '';
  role: 'operator' | 'viewer' = 'operator';
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  async submit(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      await this.auth.signup({
        name: this.name,
        email: this.email,
        password: this.password,
        role: this.role,
        team: this.team.trim() || undefined,
      });
      this.toast.success('Account created');
      void this.router.navigate(['/overview']);
    } catch (err) {
      this.error.set(extractErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
