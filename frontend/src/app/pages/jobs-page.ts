import { JsonPipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth.service';
import type { ApiResponse, JobItem, JobStatus, PaginatedJobs, QueueItem } from '../core/models';
import { ToastService } from '../core/toast.service';
import { JOB_STATUS_STYLES, extractErrorMessage, formatRelativeTime } from '../core/utils';

@Component({
  selector: 'app-jobs-page',
  imports: [FormsModule, JsonPipe],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Jobs & Dead-Letter Queue</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">Enqueue idempotent jobs, inspect attempts, and replay DLQ entries.</p>
        </div>
        @if (canEdit()) {
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              (click)="replayDlq()"
              class="rounded-xl border border-rose-300 dark:border-rose-800 px-3.5 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              ↺ Replay DLQ
            </button>
            <button
              type="button"
              (click)="enqueueOpen.set(true)"
              class="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              + Enqueue Job
            </button>
          </div>
        }
      </div>

      <div class="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <input
          [ngModel]="search()"
          (ngModelChange)="onSearch($event)"
          placeholder="Search job name or idempotency key..."
          class="flex-1 min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
        />
        <select [ngModel]="queueFilter()" (ngModelChange)="queueFilter.set($event); load()" class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-sm text-slate-900 dark:text-white">
          <option value="">All Queues</option>
          @for (q of queues(); track q.id) {
            <option [value]="q.name">{{ q.name }}</option>
          }
        </select>
        <select [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event); load()" class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-sm text-slate-900 dark:text-white">
          <option value="">All Statuses</option>
          <option value="queued">Queued</option>
          <option value="active">Active</option>
          <option value="delayed">Delayed</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="dlq">DLQ</option>
        </select>
        <button type="button" (click)="load()" class="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
          Refresh
        </button>
      </div>

      <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        @if (loading()) {
          <div class="p-4 space-y-3">
            @for (i of [1, 2, 3, 4, 5, 6]; track i) {
              <div class="h-10 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
            }
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th class="px-5 py-3 font-semibold">Job</th>
                  <th class="px-5 py-3 font-semibold">Queue</th>
                  <th class="px-5 py-3 font-semibold">Status</th>
                  <th class="px-5 py-3 font-semibold text-center">Attempts</th>
                  <th class="px-5 py-3 font-semibold text-right">Duration</th>
                  <th class="px-5 py-3 font-semibold">Updated</th>
                  <th class="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (job of jobs(); track job.id) {
                  <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td class="px-5 py-3">
                      <p class="font-semibold text-slate-900 dark:text-white">{{ job.name }}</p>
                      @if (job.idempotencyKey) {
                        <code class="text-[11px] text-slate-500">{{ job.idempotencyKey }}</code>
                      }
                    </td>
                    <td class="px-5 py-3"><code class="text-xs text-slate-600 dark:text-slate-300">{{ job.queueName }}</code></td>
                    <td class="px-5 py-3">
                      <span [class]="'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ' + statusStyles[job.status]">
                        {{ job.status }}
                      </span>
                    </td>
                    <td class="px-5 py-3 text-center text-slate-600 dark:text-slate-300">{{ job.attempts }} / {{ job.maxAttempts }}</td>
                    <td class="px-5 py-3 text-right text-slate-600 dark:text-slate-300">{{ job.durationMs != null ? job.durationMs + 'ms' : '—' }}</td>
                    <td class="px-5 py-3 text-xs text-slate-500">{{ relTime(job.createdAt) }}</td>
                    <td class="px-5 py-3 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        <button type="button" (click)="inspectJob(job.id)" class="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                          Inspect
                        </button>
                        @if (canEdit() && (job.status === 'failed' || job.status === 'dlq')) {
                          <button type="button" (click)="retry(job.id)" class="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25">
                            Retry
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="px-5 py-10 text-center text-sm text-slate-500">No jobs match the current filters.</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      @if (enqueueOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div class="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div>
              <h2 class="text-lg font-bold text-slate-900 dark:text-white">Enqueue Background Job</h2>
              <p class="text-xs text-slate-500">Use an idempotency key to prevent duplicate execution.</p>
            </div>
            <form (ngSubmit)="enqueue()" class="space-y-4">
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="text-xs text-slate-500">Queue</label>
                  <select name="queueName" [(ngModel)]="form.queueName" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white">
                    @for (q of queues(); track q.id) {
                      <option [value]="q.name">{{ q.name }}</option>
                    }
                  </select>
                </div>
                <div>
                  <label class="text-xs text-slate-500">Priority (1–10)</label>
                  <input name="priority" type="number" min="1" max="10" [(ngModel)]="form.priority" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
                </div>
              </div>
              <input name="name" required placeholder="Job name (e.g. send-welcome-email)" [(ngModel)]="form.name" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
              <div class="grid grid-cols-2 gap-3">
                <input name="idempotencyKey" placeholder="Idempotency key (optional)" [(ngModel)]="form.idempotencyKey" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
                <input name="delayMs" type="number" min="0" placeholder="Delay (ms)" [(ngModel)]="form.delayMs" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
              </div>
              <div>
                <label class="text-xs text-slate-500">JSON Payload</label>
                <textarea name="payload" rows="4" [(ngModel)]="form.payload" class="w-full font-mono text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-slate-900 dark:text-emerald-300"></textarea>
              </div>
              <div class="flex justify-end gap-2">
                <button type="button" (click)="enqueueOpen.set(false)" class="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm">Cancel</button>
                <button type="submit" class="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Enqueue</button>
              </div>
            </form>
          </div>
        </div>
      }

      @if (inspected(); as job) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div class="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div class="flex justify-between items-start gap-4">
              <div>
                <h2 class="text-lg font-bold text-slate-900 dark:text-white">{{ job.name }}</h2>
                <p class="text-xs text-slate-500">Queue: {{ job.queueName }} • Status: {{ job.status }}</p>
              </div>
              <button type="button" (click)="inspected.set(null)" class="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            @if (job.lastError) {
              <div class="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-200 font-mono">
                {{ job.lastError }}
              </div>
            }
            <div>
              <p class="text-xs font-semibold uppercase text-slate-500 mb-1">Payload</p>
              <pre class="rounded-xl bg-slate-950 text-emerald-300 p-3 text-xs overflow-x-auto">{{ job.payload | json }}</pre>
            </div>
            <div>
              <p class="text-xs font-semibold uppercase text-slate-500 mb-2">Delivery Attempts</p>
              @if (job.deliveryAttempts?.length) {
                <div class="space-y-2">
                  @for (a of job.deliveryAttempts; track a.id) {
                    <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                      <div class="flex justify-between">
                        <span class="font-semibold text-slate-800 dark:text-slate-100">Attempt #{{ a.attemptNumber }} — {{ a.event }}</span>
                        <span [class]="a.success ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-500 font-semibold'">
                          HTTP {{ a.statusCode ?? 'ERR' }} • {{ a.latencyMs }}ms
                        </span>
                      </div>
                      <code class="block truncate text-[11px] text-slate-500">X-PulseQueue-Signature: {{ a.signatureHeader }}</code>
                    </div>
                  }
                </div>
              } @else {
                <p class="text-sm text-slate-500">No webhook delivery attempts recorded.</p>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class JobsPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = environment.apiUrl;

  readonly statusStyles = JOB_STATUS_STYLES;
  readonly relTime = formatRelativeTime;

  readonly jobs = signal<JobItem[]>([]);
  readonly queues = signal<QueueItem[]>([]);
  readonly loading = signal(true);
  readonly statusFilter = signal<'' | JobStatus>('');
  readonly queueFilter = signal('');
  readonly search = signal('');
  readonly enqueueOpen = signal(false);
  readonly inspected = signal<JobItem | null>(null);
  readonly canEdit = computed(() => {
    const role = this.auth.user()?.role;
    return role === 'admin' || role === 'operator';
  });

  form = {
    queueName: 'emails',
    name: '',
    payload: '{"to":"user@example.com"}',
    priority: 5,
    idempotencyKey: '',
    delayMs: 0,
  };
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  async ngOnInit(): Promise<void> {
    const qpStatus = this.route.snapshot.queryParamMap.get('status') as JobStatus | null;
    if (qpStatus) this.statusFilter.set(qpStatus);
    await this.load();
  }

  onSearch(val: string): void {
    this.search.set(val);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.load(), 200);
  }

  async load(): Promise<void> {
    let params = new HttpParams().set('limit', '50');
    if (this.statusFilter()) params = params.set('status', this.statusFilter());
    if (this.queueFilter()) params = params.set('queueName', this.queueFilter());
    if (this.search().trim()) params = params.set('search', this.search().trim());

    try {
      const [jobsRes, qRes] = await Promise.all([
        firstValueFrom(this.http.get<ApiResponse<PaginatedJobs>>(`${this.api}/jobs`, { params })),
        firstValueFrom(this.http.get<ApiResponse<QueueItem[]>>(`${this.api}/queues`)),
      ]);
      this.jobs.set(jobsRes.data.items);
      this.queues.set(qRes.data);
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  async enqueue(): Promise<void> {
    let parsedPayload: Record<string, unknown>;
    try {
      parsedPayload = JSON.parse(this.form.payload || '{}') as Record<string, unknown>;
    } catch {
      this.toast.error('Payload must be valid JSON');
      return;
    }
    try {
      const res = await firstValueFrom(
        this.http.post<ApiResponse<{ deduplicated: boolean; job: JobItem }>>(`${this.api}/jobs`, {
          queueName: this.form.queueName,
          name: this.form.name,
          payload: parsedPayload,
          priority: Number(this.form.priority),
          delayMs: Number(this.form.delayMs),
          idempotencyKey: this.form.idempotencyKey.trim() || null,
        })
      );
      this.toast.success(
        res.data.deduplicated
          ? 'Idempotent duplicate skipped (existing job returned)'
          : 'Job enqueued'
      );
      this.enqueueOpen.set(false);
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }

  async retry(id: string): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${this.api}/jobs/${id}/retry`, {}));
      this.toast.success('Job re-queued for retry');
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }

  async replayDlq(): Promise<void> {
    try {
      const body: Record<string, unknown> = { limit: 50 };
      if (this.queueFilter()) body['queueName'] = this.queueFilter();
      const res = await firstValueFrom(
        this.http.post<ApiResponse<{ replayed: number }>>(`${this.api}/jobs/dlq/replay`, body)
      );
      this.toast.success(`Replayed ${res.data.replayed} DLQ job(s)`);
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }

  async inspectJob(id: string): Promise<void> {
    try {
      const res = await firstValueFrom(this.http.get<ApiResponse<JobItem>>(`${this.api}/jobs/${id}`));
      this.inspected.set(res.data);
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }
}
