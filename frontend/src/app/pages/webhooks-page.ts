import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth.service';
import type { ApiResponse, WebhookEndpoint } from '../core/models';
import { ToastService } from '../core/toast.service';
import { extractErrorMessage, formatRelativeTime } from '../core/utils';

@Component({
  selector: 'app-webhooks-page',
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Webhook Endpoints</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">HMAC-SHA256 signed outbound notifications with secret rotation and test pings.</p>
        </div>
        @if (canEdit()) {
          <button type="button" (click)="open.set(true)" class="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400">
            + Add Endpoint
          </button>
        }
      </div>

      @if (loading()) {
        <div class="space-y-4">
          @for (i of [1, 2, 3]; track i) {
            <div class="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
          }
        </div>
      } @else {
        <div class="space-y-4">
          @for (h of hooks(); track h.id) {
            <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="font-semibold text-slate-900 dark:text-white">{{ h.name }}</h3>
                    <span [class]="h.isActive
                      ? 'rounded-full px-2 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : 'rounded-full px-2 py-0.5 text-[11px] font-semibold bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'">
                      {{ h.isActive ? 'Active' : 'Disabled' }}
                    </span>
                  </div>
                  <code class="text-xs text-slate-500 dark:text-slate-400 break-all">{{ h.url }}</code>
                </div>
                @if (canEdit()) {
                  <div class="flex items-center gap-1.5">
                    <button type="button" (click)="sendPing(h)" class="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                      Test Ping
                    </button>
                    @if (isAdmin()) {
                      <button type="button" (click)="rotateSecret(h)" class="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800" title="Rotate secret">
                        Rotate
                      </button>
                      <button type="button" (click)="remove(h)" class="rounded-lg px-2.5 py-1.5 text-xs text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50" title="Delete">
                        Delete
                      </button>
                    }
                  </div>
                }
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div class="flex flex-wrap items-center gap-1.5">
                  @for (ev of h.events; track ev) {
                    <code class="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-300">{{ ev }}</code>
                  }
                </div>
                <div class="flex items-center gap-3 text-slate-500">
                  <span>Last: {{ relTime(h.lastDeliveryAt) }} {{ h.lastStatus ? '(HTTP ' + h.lastStatus + ')' : '' }}</span>
                  <button type="button" (click)="copySecret(h.secret)" class="text-emerald-600 dark:text-emerald-400 font-semibold">
                    Copy Secret
                  </button>
                </div>
              </div>
            </div>
          } @empty {
            <p class="text-sm text-slate-500 py-8 text-center">No webhook endpoints registered yet.</p>
          }
        </div>
      }

      @if (open()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div>
              <h2 class="text-lg font-bold text-slate-900 dark:text-white">Add Webhook Endpoint</h2>
              <p class="text-xs text-slate-500">An HMAC-SHA256 signing secret is generated automatically.</p>
            </div>
            <form (ngSubmit)="create()" class="space-y-4">
              <input name="name" required placeholder="Endpoint name" [(ngModel)]="form.name" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
              <input name="url" type="url" required placeholder="https://api.example.com/webhooks/pulsequeue" [(ngModel)]="form.url" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
              <input name="events" required placeholder="Events (comma separated)" [(ngModel)]="form.events" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white" />
              <div class="flex justify-end gap-2">
                <button type="button" (click)="open.set(false)" class="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm">Cancel</button>
                <button type="submit" class="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Save Endpoint</button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class WebhooksPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly api = environment.apiUrl;

  readonly relTime = formatRelativeTime;
  readonly hooks = signal<WebhookEndpoint[]>([]);
  readonly loading = signal(true);
  readonly open = signal(false);
  readonly canEdit = computed(() => {
    const role = this.auth.user()?.role;
    return role === 'admin' || role === 'operator';
  });
  readonly isAdmin = computed(() => this.auth.user()?.role === 'admin');

  form = { name: '', url: '', events: 'job.completed,job.dlq' };

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<ApiResponse<WebhookEndpoint[]>>(`${this.api}/webhooks`)
      );
      this.hooks.set(res.data);
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  async create(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.api}/webhooks`, {
          name: this.form.name,
          url: this.form.url,
          events: this.form.events.split(',').map((s) => s.trim()).filter(Boolean),
        })
      );
      this.toast.success('Webhook endpoint registered with HMAC secret');
      this.open.set(false);
      this.form = { name: '', url: '', events: 'job.completed,job.dlq' };
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }

  async sendPing(h: WebhookEndpoint): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.post<
          ApiResponse<{ success: boolean; statusCode: number | null; latencyMs: number; error: string | null }>
        >(`${this.api}/webhooks/${h.id}/ping`, {})
      );
      if (res.data.success) {
        this.toast.success(`Delivered HTTP ${res.data.statusCode} in ${res.data.latencyMs}ms`);
      } else {
        this.toast.error(`Delivery failed: ${res.data.error || 'HTTP ' + res.data.statusCode}`);
      }
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }

  async rotateSecret(h: WebhookEndpoint): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${this.api}/webhooks/${h.id}/rotate-secret`, {}));
      this.toast.success('Signing secret rotated');
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }

  async remove(h: WebhookEndpoint): Promise<void> {
    if (!window.confirm(`Delete webhook "${h.name}"?`)) return;
    try {
      await firstValueFrom(this.http.delete(`${this.api}/webhooks/${h.id}`));
      this.toast.success('Webhook deleted');
      await this.load();
    } catch (err) {
      this.toast.error(extractErrorMessage(err));
    }
  }

  copySecret(secret: string): void {
    void navigator.clipboard.writeText(secret);
    this.toast.info('Signing secret copied');
  }
}
