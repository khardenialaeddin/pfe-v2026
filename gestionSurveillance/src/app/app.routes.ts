import { Routes } from '@angular/router';
import { PageLogin } from './page-login/page-login';
import { Dashbord } from './admin/dashbord/dashbord';
import { DashbordEmp } from './employe/dashbord/dashbord';
import { Employes } from './admin/employes/employes';
import { Projets } from './admin/projets/projets';
import { Conges } from './admin/conges/conges';
import { Pauses } from './admin/pauses/pauses';
import { Notifications } from './admin/notifications/notifications';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: PageLogin },
   // Admin routes
  {
    path: 'admin',
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: Dashbord },
      { path: 'employes', component: Employes },
      { path: 'projets', component: Projets },
      { path: 'conges', component: Conges },
      { path: 'pauses', component: Pauses },
      { path: 'notifications', component: Notifications },

    ]
  },

  // Employé routes
  {
    path: 'employe',
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashbordEmp },
    ]
  },

  // 404 fallback
  { path: '**', redirectTo: 'login' }
];