import { inject, PLATFORM_ID } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { SocketService } from './Services2/socket-service';

export const employeAgentGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const socketService = inject(SocketService);
  const platformId = inject(PLATFORM_ID);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const userData = localStorage.getItem('user');
  if (!userData) {
    return router.createUrlTree(['/login']);
  }

  if (state.url.startsWith('/employe/installation-agent')) {
    return true;
  }

  try {
    await firstValueFrom(socketService.pingLauncher());
    localStorage.setItem('iowatch_agent_installe', 'true');
    localStorage.removeItem('iowatch_agent_download_requested');
    return true;
  } catch {
    localStorage.removeItem('iowatch_agent_installe');
    return router.createUrlTree(['/employe/installation-agent']);
  }
};
