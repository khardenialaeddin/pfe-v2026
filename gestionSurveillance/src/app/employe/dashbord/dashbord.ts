import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { EmployeService } from '../../Services/employe';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';

// Enregistrer les données de la langue française
registerLocaleData(localeFr, 'fr-FR');

@Component({
  selector: 'app-dashbord',
  imports: [CommonModule, RouterModule],
  templateUrl: './dashbord.html',
  styleUrl: './dashbord.css',
})
export class DashbordEmp {


  user: any = {};
  employe:any;

  currentTime: Date = new Date();
  timeInterval: any;
  today: Date = new Date();

  constructor(private employeService: EmployeService,
    private router: Router,@Inject(PLATFORM_ID) private platformId: Object
          
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }
    }
  }

  
  ToConges(){this.router.navigate(['/employe/conges']);}

  toPointages(){this.router.navigate(['/employe/pointage']);}

  toRapports(){this.router.navigate(['/employe/rapport']);}


   //log out 
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

  showDialog() {
    alert('Fonctionnalité de demande de congé à implémenter');
  }

    ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }
      this.loadUserInfos();
      this.timeInterval = setInterval(() => {
      this.currentTime = new Date();
    }, 1000);
    }
  }

  ngOnDestroy() {
  if (this.timeInterval) {
    clearInterval(this.timeInterval);
  }
  }





 loadUserInfos() {
  const employeEmail = this.user.email;

  this.employeService.getEmployeByEmail(employeEmail).subscribe({
    next: (employe) => {
      console.log('Employé trouvé:', employe);
      this.employe = employe;
    },
    error: (err) => {
      console.error('Erreur lors de la récupération de l\'employé:', err);
    }
  });
}



}
