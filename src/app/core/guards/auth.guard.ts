import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const authService = inject(AuthService); 

  if (authService.isLoggedIn()) {
    return true; // Kullanıcı giriş yapmışsa geçişe izin ver
  }

  // Giriş yapmamışsa Auth sayfasına yönlendir, ama gitmek istediği URL'i cebine koy!
  return router.createUrlTree(['/auth'], { queryParams: { returnUrl: state.url } });
};