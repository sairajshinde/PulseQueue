import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastService } from './core/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <router-outlet />
    @if (toast.toasts().length > 0) {
      <div class="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        @for (t of toast.toasts(); track t.id) {
          <div
            [class]="t.kind === 'error'
              ? 'rounded-xl px-4 py-3 text-sm font-medium shadow-xl border bg-rose-600 text-white border-rose-500 flex items-center justify-between gap-3'
              : t.kind === 'info'
                ? 'rounded-xl px-4 py-3 text-sm font-medium shadow-xl border bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-700 dark:border-slate-200 flex items-center justify-between gap-3'
                : 'rounded-xl px-4 py-3 text-sm font-medium shadow-xl border bg-emerald-600 text-white border-emerald-500 flex items-center justify-between gap-3'"
          >
            <span>{{ t.text }}</span>
            <button type="button" (click)="toast.dismiss(t.id)" class="opacity-80 hover:opacity-100">✕</button>
          </div>
        }
      </div>
    }
  `,
})
export class App {
  readonly toast = inject(ToastService);
}
