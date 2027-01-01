import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import type { ApiResponse, MetricsOverview } from '../core/models';
import { extractErrorMessage } from '../core/utils';

@Component({
  selector: 'app-overview-page',
  imports: [RouterLink],
  template: `
    @if (loading()) {
      <div class="space-y-6">
        <div class="h-8 w-52 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
          }
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
          <div class="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
        </div>
      </div>
    } @else if (error(); as err) {
      <div class="rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-200 flex justify-between items-center">
        <span>{{ err }}</span>
        <button type="button" (click)="load()" class="underline font-semibold">Retry</button>
      </div>
    } @else if (data(); as d) {
      <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">System Overview</h1>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Real-time queue throughput, delivery reliability, and worker latency.
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="load()"
              class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Refresh
            </button>
            <a
              routerLink="/jobs"
              [queryParams]="{ status: 'dlq' }"
              class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Inspect DLQ →
            </a>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p class="text-sm font-medium text-slate-500 dark:text-slate-400">Total Jobs (24h+)</p>
            <p class="mt-3 text-2xl font-bold text-slate-900 dark:text-white">{{ d.kpis.totalJobs }}</p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{{ d.kpis.queuedCount }} queued/delayed</p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p class="text-sm font-medium text-slate-500 dark:text-slate-400">Success Rate</p>
            <p class="mt-3 text-2xl font-bold text-emerald-600 dark:text-emerald-400">{{ d.kpis.successRate }}%</p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{{ d.kpis.activeCount }} currently active</p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p class="text-sm font-medium text-slate-500 dark:text-slate-400">Dead-Letter Queue</p>
            <p class="mt-3 text-2xl font-bold text-rose-600 dark:text-rose-400">{{ d.kpis.dlqCount }}</p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Jobs awaiting replay</p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p class="text-sm font-medium text-slate-500 dark:text-slate-400">Latency (p50 / p95)</p>
            <p class="mt-3 text-2xl font-bold text-amber-600 dark:text-amber-400">{{ d.kpis.p50LatencyMs }}ms</p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">p95: {{ d.kpis.p95LatencyMs }}ms</p>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h2 class="text-base font-semibold text-slate-900 dark:text-white">24h Job Throughput</h2>
                <p class="text-xs text-slate-500">Completed vs failed/DLQ per 2-hour window</p>
              </div>
              <div class="flex items-center gap-3 text-xs text-slate-500">
                <span class="inline-flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>Completed</span>
                <span class="inline-flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-rose-500"></span>Failed</span>
              </div>
            </div>
            <div class="h-64 flex items-end gap-2 pt-4">
              @for (pt of d.throughput; track pt.label) {
                <div class="flex-1 flex flex-col items-center gap-1 min-w-0 h-full justify-end" [title]="pt.label + ': ' + pt.completed + ' completed, ' + pt.failed + ' failed'">
                  <div class="w-full flex items-end justify-center gap-0.5 flex-1">
                    <div
                      class="w-1/2 max-w-[14px] rounded-t bg-emerald-500/85 transition-all"
                      [style.height.%]="barHeight(pt.completed, maxThroughput())"
                    ></div>
                    <div
                      class="w-1/2 max-w-[14px] rounded-t bg-rose-500/85 transition-all"
                      [style.height.%]="barHeight(pt.failed, maxThroughput())"
                    ></div>
                  </div>
                  <span class="text-[10px] text-slate-400 truncate max-w-full">{{ pt.label }}</span>
                </div>
              }
            </div>
          </div>

          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 class="text-base font-semibold text-slate-900 dark:text-white">Queue Breakdown</h2>
            <p class="text-xs text-slate-500 mb-4">Completed vs DLQ jobs by queue</p>
            <div class="space-y-4">
              @for (q of d.queueBreakdown; track q.queueName) {
                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs">
                    <code class="font-semibold text-slate-800 dark:text-slate-200">{{ q.queueName }}</code>
                    <span class="text-slate-500">{{ q.completed }} done • {{ q.dlq }} DLQ ({{ q.total }} total)</span>
                  </div>
                  <div class="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                    <div
                      class="h-full bg-emerald-500 transition-all"
                      [style.width.%]="q.total > 0 ? (q.completed / q.total) * 100 : 0"
                    ></div>
                    <div
                      class="h-full bg-rose-500 transition-all"
                      [style.width.%]="q.total > 0 ? (q.dlq / q.total) * 100 : 0"
                    ></div>
                  </div>
                </div>
              } @empty {
                <p class="text-sm text-slate-500 py-8 text-center">No queue activity yet.</p>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class OverviewPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  readonly data = signal<MetricsOverview | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly maxThroughput = computed(() => {
    const pts = this.data()?.throughput ?? [];
    return Math.max(1, ...pts.flatMap((p) => [p.completed, p.failed]));
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  barHeight(val: number, max: number): number {
    if (val <= 0) return 2;
    return Math.max(6, Math.round((val / max) * 100));
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.loading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<ApiResponse<MetricsOverview>>(`${this.api}/metrics/overview`)
      );
      this.data.set(res.data);
    } catch (err) {
      this.error.set(extractErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}
