import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import type { ApiResponse, AuthSession } from './models';

let isRefreshing = false;
const refreshToken$ = new BehaviorSubject<string | null>(null);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const http = inject(HttpClient);
  const skipAuth =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/signup') ||
    req.url.includes('/auth/refresh') ||
    req.url.includes('/auth/logout');

  const cloned = req.clone({
    withCredentials: true,
    setHeaders:
      auth.accessToken && !skipAuth ? { Authorization: `Bearer ${auth.accessToken}` } : {},
  });

  return next(cloned).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || err.status !== 401 || skipAuth) {
        return throwError(() => err);
      }

      if (isRefreshing) {
        return refreshToken$.pipe(
          filter((token): token is string => token !== null),
          take(1),
          switchMap((token) =>
            next(
              req.clone({
                withCredentials: true,
                setHeaders: { Authorization: `Bearer ${token}` },
              })
            )
          )
        );
      }

      isRefreshing = true;
      refreshToken$.next(null);

      return http
        .post<ApiResponse<AuthSession>>(
          `${environment.apiUrl}/auth/refresh`,
          {},
          { withCredentials: true }
        )
        .pipe(
          switchMap((res) => {
            isRefreshing = false;
            auth.setSession(res.data);
            refreshToken$.next(res.data.accessToken);
            return next(
              req.clone({
                withCredentials: true,
                setHeaders: { Authorization: `Bearer ${res.data.accessToken}` },
              })
            );
          }),
          catchError((refreshErr) => {
            isRefreshing = false;
            auth.clear();
            return throwError(() => refreshErr);
          })
        );
    })
  );
};
