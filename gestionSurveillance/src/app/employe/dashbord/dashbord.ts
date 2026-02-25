import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule } from '@angular/router';

@Component({
  selector: 'app-dashbord',
  imports: [CommonModule, RouterModule],
  templateUrl: './dashbord.html',
  styleUrl: './dashbord.css',
})
export class DashbordEmp {


   user: any = {};

  constructor(private router: Router,@Inject(PLATFORM_ID) private platformId: Object
          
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


}
