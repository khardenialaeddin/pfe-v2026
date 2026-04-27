import { Component, Inject, OnDestroy, PLATFORM_ID  } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';


@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.html',
  styleUrl: './settings.css'
})
export class SettingsComponent {


  user: any = {};
  isDarkMode = false;


  constructor(
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      this.loadThemePreference();
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  // ─── Navigation ──────────────────────────────────────────
  ToEmployee()      { this.router.navigate(['/admin/employes']);      }
  toSurveillance()  { this.router.navigate(['/admin/surveillance']);  }
  ToConges()        { this.router.navigate(['/admin/conges']);        }
  toPauses()        { this.router.navigate(['/admin/pauses']);        }
  toDashbord()      { this.router.navigate(['/admin/dashboard']);     }
  toNotifications() { this.router.navigate(['/admin/notifications']); }
  toSettings()      { this.router.navigate(['/admin/settings']);      }
  toProjets()       { this.router.navigate(['/admin/projets']);       }

  // ─── Logout ──────────────────────────────────────────────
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
