import { Routes } from '@angular/router';
import { PageLogin } from './page-login/page-login';
import { Dashbord } from './admin/dashbord/dashbord';
import { DashbordEmp } from './employe/dashbord/dashbord';
import { Employes } from './admin/employes/employes';
import { Projets } from './admin/projets/projets';
import { Conges } from './admin/conges/conges';
import { Pauses } from './admin/pauses/pauses';
import { Notifications } from './admin/notifications/notifications';
import { CongesEmp } from './employe/conges/conges';
import { Pointages } from './employe/pointages/pointages';
import { Rapports } from './employe/rapports/rapports';
import { Surveillance } from './admin/surveillance/surveillance';
import { SettingsComponent } from './admin/settings/settings';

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
      {path:'surveillance' , component:Surveillance},
      { path: 'pauses', component: Pauses },
      { path: 'notifications', component: Notifications },
      {path: 'settings', component: SettingsComponent}

    ]
  },

  // Employé routes
  {
    path: 'employe',
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashbordEmp },
      {path: 'conges', component: CongesEmp },
      {path: 'pointage', component: Pointages },
      {path: 'rapport', component: Rapports },
    ]
  },

  // 404 fallback
  { path: '**', redirectTo: 'login' }
];