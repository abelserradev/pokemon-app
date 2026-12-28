import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { Auth } from '../services/auth';
import { loginQueryFor } from './auth-return';

export const authGuard: CanActivateFn = (_route, state) => {
  // DEV-only short-circuit so /equipo (and other guarded routes) load without a token.
  if (environment.bypassAuth) {
    return true;
  }

  const authService = inject(Auth);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  // Keep the page they asked for, so login can explain the redirect and send them back.
  router.navigate(['/login'], { queryParams: loginQueryFor(state.url) });
  return false;
};
