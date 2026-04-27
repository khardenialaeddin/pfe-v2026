import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';


@Component({
  selector: 'app-surveillance',
  imports: [CommonModule, FormsModule],
  templateUrl: './surveillance.html',
  styleUrl: './surveillance.css',
})
export class Surveillance {
 user: any = {};
 isDarkMode = false;

  constructor(private router: Router,@Inject(PLATFORM_ID) private platformId: Object
  
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      this.loadThemePreference();
      if (!this.user) {
        this.router.navigate(['/login']);
      }
    }
  }

  ToEmployee(){this.router.navigate(['/admin/employes']);}

  //ToDashboard(){}

  ToConges(){this.router.navigate(['/admin/conges']);}

  toPauses(){this.router.navigate(['/admin/pauses']);}

  toProjets(){this.router.navigate(['/admin/projets']);}

  toNotifications(){ this.router.navigate(['/admin/notifications']);}

   //log out 
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

  toggleTheme() {
    this.isDarkMode = !this.isDarkMode;
    this.saveThemePreference();
  }

  private loadThemePreference() {
    if (!isPlatformBrowser(this.platformId)) return;
    this.isDarkMode = localStorage.getItem('admin_theme') === 'dark';
  }

  private saveThemePreference() {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem('admin_theme', this.isDarkMode ? 'dark' : 'light');
  }
}
