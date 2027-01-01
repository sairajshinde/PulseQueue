import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth.service';
import type { ApiResponse, QueueItem } from '../core/models';
import { ToastService } from '../core/toast.service';
import { extractErrorMessage } from '../core/utils';

@Component({
  selector: 'app-queues-page',
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Queues</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">Concurrency limits, exponential backoff policies, and pause controls.</p>
        </div>
        @if (canEdit()) {
          <button
            type="button"
            (click)="open.set(true)"
            class="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            + New Queue
          </button>
        }
      </div>

      @if (loading()) {
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
          }
        </div>
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          @for (q of queues(); track q.id) {
            <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <code class="text-base font-bold text-slate-900 dark:text-white">{{ q.name }}</code>
                    <span [class]="q.isPaused
                      ? 'rounded-full px-2 py-0.5 text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                      : 'rounded-full px-2 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'">
                      {{ q.isPaused ? 'Paused' : 'Running' }}
                    </span>
                  </div>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{{ q.description || 'Background task queue' }}</p>
                </div>
                @if (canEdit()) {
                  <button
                    type="button"
                    (click)="togglePause(q)"
                    class="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {{ q.isPaused ? 'Resume' : 'Pause' }}
                  </button>
                }
              </div>

              <div class="grid grid-cols-4 gap-2 text-center">
                <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 py-2">
                  <p class="text-lg font-bold text-slate-700 dark:text-slate-200">{{ q.counts.queued + q.counts.delayed }}</p>
                  <p class="text-[11px] text-slate-500">Queued</p>
                </div>
                <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 py-2">
                  <p class="text-lg font-bold text-cyan-600 dark:text-cyan-400">{{ q.counts.active }}</p>
                  <p class="text-[11px] text-slate-500">Active</p>
                </div>
                <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 py-2">
                  <p class="text-lg font-bold text-emerald-600 dark:text-emerald-400">{{ q.counts.completed }}</p>
                  <p class="text-[11px] text-slate-500">Done</p>
                </div>
                <div class="rounded-xl bg-slate-50 dark:bg-slate-800/60 py-2">
                  <p class="text-lg font-bold text-rose-600 dark:text-rose-400">{{ q.counts.dlq }}</p>
                  <p class="text-[11px] text-slate-500">DLQ</p>
                </div>
              </div>

              <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span>Concurrency: <strong>{{ q.concurrency }}</strong></span>
                <span>Retries: <strong>{{ q.maxRetries }}</strong></span>
                <span>Backoff: <strong>{{ q.backoffMs }}ms</strong></span>
                <span>Rate: <strong>{{ q.rateLimitPerSec }}/s</strong></span>
              </div>
            </div>
          }
        </div>
      }

      @if (open()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div>
              <h2 class="text-lg font-bold text-slate-900 dark:text-white">Create Queue</h2>
              <p class="text-xs text-slate-500">Define worker concurrency and retry backoff.</p>
            </div>
            <form (ngSubmit)="create()" class="space-y-3.5">
              <input name="name" required pattern="[a-z0-9-]+" placeholder="Queue name (e.g. notifications)" [(ngModel)]="form.name" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
              <input name="description" placeholder="Description" [(ngModel)]="form.description" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
              <div class="grid grid-cols-2 gap-3">
                <div><label class="text-xs text-slate-500">Concurrency</label><input name="concurrency" type="number" min="1" max="100" [(ngModel)]="form.concurrency" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" /></div>
                <div><label class="text-xs text-slate-500">Max Retries</label><input name="maxRetries" type="number" min="0" max="10" [(ngModel)]="form.maxRetries" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" /></div>
                <div><label class="text-xs text-slate-500">Backoff Base (ms)</label><input name="backoffMs" type="number" min="500" [(ngModel)]="form.backoffMs" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" /></div>
                <div><label class="text-xs text-slate-500">Rate Limit / sec</label><input name="rateLimitPerSec" type="number" min="1" [(ngModel)]="form.rateLimitPerSec" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" /></div>
              </div>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="open.set(false)" class="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm">Cancel</button>
                <button type="submit" class="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Create Queue</button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class QueuesPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly api = environment.apiUrl;

  readonly queues = signal<QueueItem[]>([]);
  readonly loading = signal(true);
  readonly open = signal(false);
  readonly canEdit = computed(() => {
    const role = this.auth.user()?.role;
    return role === 'admin' || role === 'operator';
  });

  form = { name: '', description: '', concurrency: 5, maxRetries: 3, backoffMs: 5000, rateLimitPerSec: 50 };

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    try {
      const res = await firstValueFrom(this.http.get<ApiResponse<QueueItem[]>>(`${this.api}/queues`));
      this.queues.set(res.data);
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  async togglePause(q: QueueItem): Promise<void> {
    try {
      await firstValueFrom(
        this.http.patch(`${this.api}/queues/${q.id}`, { isPaused: !q.isPaused })
      );
      this.toast.success(`Queue "${q.name}" ${q.isPaused ? 'resumed' : 'paused'}`);
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }

  async create(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.api}/queues`, {
          ...this.form,
          name: this.form.name.toLowerCase(),
        })
      );
      this.toast.success(`Queue "${this.form.name}" created`);
      this.open.set(false);
      this.form = { name: '', description: '', concurrency: 5, maxRetries: 3, backoffMs: 5000, rateLimitPerSec: 50 };
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }
}
