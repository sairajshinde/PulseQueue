import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { AppShell } from './layout/app-shell';
import { LoginPage } from './pages/login-page';
import { SignupPage } from './pages/signup-page';
import { OverviewPage } from './pages/overview-page';
import { QueuesPage } from './pages/queues-page';
import { JobsPage } from './pages/jobs-page';
import { WebhooksPage } from './pages/webhooks-page';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  { path: 'signup', component: SignupPage },
  {
    path: '',
    component: AppShell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: 'overview', component: OverviewPage },
      { path: 'queues', component: QueuesPage },
      { path: 'jobs', component: JobsPage },
      { path: 'webhooks', component: WebhooksPage },
    ],
  },
  { path: '**', redirectTo: 'overview' },
];
