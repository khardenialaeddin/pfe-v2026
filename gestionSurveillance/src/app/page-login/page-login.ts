import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { LoginService } from '../Services/login';
import { SocketService } from '../Services2/socket-service';

@Component({
  selector: 'app-page-login',
  imports: [CommonModule, FormsModule],
  templateUrl: './page-login.html',
  styleUrl: './page-login.css',
})
export class PageLogin {
  email: string = '';
  password: string = '';
  errorMessage: string = '';

  constructor(
    private loginService: LoginService,
    private socketService: SocketService,
    private router: Router
  ) {}

  onSubmit() {
    this.loginService.login(this.email, this.password).subscribe({
      next: (res: any) => {
        localStorage.setItem('token', res.jwt);
        localStorage.setItem('user', JSON.stringify(res.user));

        const role = res.user.fonction?.trim().toLowerCase();
        if (role === 'admin') {
          this.router.navigate(['/admin/dashboard']);
        } else if (role === 'employe') {
          this.redirigerEmployeSelonInstallation();
        } else {
          this.errorMessage = `Role non reconnu : "${role}" (verifiez le champ 'fonction' dans Strapi)`;
        }
      },
      error: (err) => {
        console.log('Erreur Strapi :', err.error?.error?.message);
        this.errorMessage = err.error?.error?.message || 'Email ou mot de passe incorrect';
      }
    });
  }

  private redirigerEmployeSelonInstallation(): void {
    this.socketService.pingLauncher().subscribe({
      next: () => {
        localStorage.setItem('iowatch_agent_installe', 'true');
        localStorage.removeItem('iowatch_agent_download_requested');
        this.router.navigate(['/employe/dashboard']);
      },
      error: () => {
        localStorage.removeItem('iowatch_agent_installe');
        this.router.navigate(['/employe/installation-agent']);
      }
    });
  }
}
