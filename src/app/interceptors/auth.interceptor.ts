import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { catchError } from 'rxjs/operators';
import { throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { loginQueryFor } from '../guards/auth-return';

// El JWT solo viaja a nuestra API. Exigir `/` o `?` tras la base evita
// que un prefijo parecido (`/api-v2`, `api.example.com.evil`) lo reciba.
function isOwnApiRequest(url: string): boolean {
  const apiUrl = environment.apiUrl.replace(/\/+$/, '');
  if (!apiUrl || !url.startsWith(apiUrl)) {
    return false;
  }
  const next = url.charAt(apiUrl.length);
  return next === '' || next === '/' || next === '?';
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const router = inject(Router);

  // Solo agregar token si estamos en el navegador. Las peticiones externas
  // (PokeAPI) tampoco cierran la sesión ante un 401.
  if (isPlatformBrowser(platformId) && isOwnApiRequest(req.url)) {
    const token = localStorage.getItem('token');

    if (token) {
      // Clonar la petición y agregar el header de autorización
      const authReq = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      });

      return next(authReq).pipe(
        catchError((error: HttpErrorResponse) => {
          // With bypassAuth, keep the page mounted so UI can soft-fail (empty team / PokeAPI search).
          if (error.status === 401 && !environment.bypassAuth) {
            if (isPlatformBrowser(platformId)) {
              localStorage.removeItem('token');
              router.navigate(['/login'], { queryParams: loginQueryFor(router.url) });
            }
          }
          return throwError(() => error);
        }),
      );
    }
  }

  return next(req);
};
