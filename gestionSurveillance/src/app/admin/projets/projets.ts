import { isPlatformBrowser } from '@angular/common';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-projets',
  imports: [],
  templateUrl: './projets.html',
  styleUrl: './projets.css',
})
export class Projets {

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

  ToEmployee(){this.router.navigate(['/admin/employes']);}

  ToSurveillance(){}

  ToConges(){this.router.navigate(['/admin/conges']);}

  toPauses(){this.router.navigate(['/admin/pauses']);}

  toDashbord(){this.router.navigate(['/admin/dashboard']);}

  toNotifications(){ this.router.navigate(['/admin/notifications']);}

   //log out 
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

}
