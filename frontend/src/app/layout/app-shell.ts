import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth.service';
import { ThemeService } from '../core/theme.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <!-- Desktop Sidebar -->
      <aside class="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        <div class="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-sm">
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
          </div>
          <div>
            <p class="text-base font-bold tracking-tight text-slate-900 dark:text-white">PulseQueue</p>
            <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400">Queues & Webhooks</p>
          </div>
        </div>

        <nav class="flex-1 p-3 space-y-1">
          @for (item of nav; track item.to) {
            <a
              [routerLink]="item.to"
              routerLinkActive="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              [routerLinkActiveOptions]="{ exact: false }"
              class="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 transition-colors"
            >
              <span>{{ item.label }}</span>
            </a>
          }
          <div class="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800">
            <a
              [href]="docsUrl"
              target="_blank"
              rel="noreferrer"
              class="flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70"
            >
              <span>OpenAPI Docs</span>
              <span>↗</span>
            </a>
          </div>
        </nav>

        @if (auth.user(); as u) {
          <div class="border-t border-slate-200 dark:border-slate-800 p-4">
            <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
              <div class="flex items-center justify-between gap-2">
                <p class="truncate text-sm font-semibold text-slate-900 dark:text-white">{{ u.name }}</p>
                <span class="rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-semibold capitalize">
                  {{ u.role }}
                </span>
              </div>
              <p class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{{ u.email }}</p>
            </div>
            <button
              type="button"
              (click)="logout()"
              class="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Sign Out
            </button>
          </div>
        }
      </aside>

      <!-- Mobile Drawer -->
      @if (drawerOpen()) {
        <div class="fixed inset-0 z-40 lg:hidden flex">
          <div class="fixed inset-0 bg-slate-950/50" (click)="drawerOpen.set(false)"></div>
          <aside class="relative z-10 w-64 max-w-[80vw] bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <span class="text-base font-bold text-slate-900 dark:text-white">PulseQueue</span>
              <button type="button" (click)="drawerOpen.set(false)" class="rounded-lg p-1 text-slate-500">✕</button>
            </div>
            <nav class="flex-1 p-3 space-y-1">
              @for (item of nav; track item.to) {
                <a
                  [routerLink]="item.to"
                  (click)="drawerOpen.set(false)"
                  routerLinkActive="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  class="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400"
                >
                  {{ item.label }}
                </a>
              }
            </nav>
            <div class="p-4 border-t border-slate-200 dark:border-slate-800">
              <button type="button" (click)="logout()" class="w-full rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-sm font-medium">
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      }

      <div class="flex-1 min-w-0 flex flex-col">
        <header class="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md px-4 sm:px-6 lg:px-8">
          <div class="flex items-center gap-3">
            <button type="button" (click)="drawerOpen.set(true)" class="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300" aria-label="Open menu">
              <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
            </button>
            <span class="inline-flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <span class="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Worker Loop Active
            </span>
          </div>
          <button
            type="button"
            (click)="theme.toggle()"
            class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Toggle theme"
          >
            @if (theme.dark()) {
              <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></svg>
            } @else {
              <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" /></svg>
            }
          </button>
        </header>
        <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
})
export class AppShell {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly drawerOpen = signal(false);
  readonly docsUrl = environment.apiUrl.replace(/\/api\/?$/, '') + '/api-docs';

  readonly nav = [
    { to: '/overview', label: 'Overview' },
    { to: '/queues', label: 'Queues' },
    { to: '/jobs', label: 'Jobs & DLQ' },
    { to: '/webhooks', label: 'Webhooks' },
  ];

  async logout(): Promise<void> {
    await this.auth.logout();
    this.toast.info('Signed out');
    void this.router.navigate(['/login']);
  }
}
