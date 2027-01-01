import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import type { ApiResponse, AuthSession, User } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  readonly user = signal<User | null>(null);
  readonly isLoading = signal(true);
  accessToken: string | null = null;
  private initPromise: Promise<void> | null = null;

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = firstValueFrom(
      this.http.post<ApiResponse<AuthSession>>(`${this.api}/auth/refresh`, {})
    )
      .then((res) => {
        this.accessToken = res.data.accessToken;
        this.user.set(res.data.user);
      })
      .catch(() => this.clear())
      .finally(() => this.isLoading.set(false));
    return this.initPromise;
  }

  setSession(session: AuthSession): void {
    this.accessToken = session.accessToken;
    this.user.set(session.user);
  }

  clear(): void {
    this.accessToken = null;
    this.user.set(null);
  }

  async login(email: string, password: string): Promise<User> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<AuthSession>>(`${this.api}/auth/login`, { email, password })
    );
    this.setSession(res.data);
    return res.data.user;
  }

  async signup(payload: {
    name: string;
    email: string;
    password: string;
    role: 'operator' | 'viewer';
    team?: string;
  }): Promise<User> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<AuthSession>>(`${this.api}/auth/signup`, payload)
    );
    this.setSession(res.data);
    return res.data.user;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${this.api}/auth/logout`, {}));
    } finally {
      this.clear();
    }
  }
}
