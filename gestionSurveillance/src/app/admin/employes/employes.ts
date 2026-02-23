import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Employe } from '../../Services/employe';
import { CardEmp } from '../../shared/components/card-emp/card-emp';


@Component({
  selector: 'app-employes',
  imports: [CommonModule, FormsModule,HttpClientModule,CardEmp],
  templateUrl: './employes.html',
  styleUrl: './employes.css',
})
export class Employes {

  user: any = {};
  displayModal: boolean = false;

localisation: string = '';
department: string = ''; 
nomComplet: string = '';
position: string = '';
email: string = '';
phone: string = '';


employes: any[] = [];


  constructor(
    private router: Router,
    private employeService: Employe,
    @Inject(PLATFORM_ID) private platformId: Object
  
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }
    }
  }

  ToDashbord(){this.router.navigate(['/admin/dashboard']);}

  ToSurveillance(){}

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


  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }

      this.employeService.GetAll().subscribe({
      next: (res) => {
        this.employes = res.data;
      },
      error: (err) => {
        console.error('Error loading employes:', err);
        this.employes = [];
      }
    });


    }
  }

   showDialog() {
    this.displayModal = true;
  }

  closeDialog() {
    this.displayModal = false;
    this.resetForm();
  }

  closeDialogOnOverlay(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closeDialog();
    }
  }

  resetForm() {
    this.nomComplet = '';
    this.email = '';
    this.phone = '';
    this.position = '';
    this.department = '';
    this.localisation = '';
  }

  saveEmployee() {
    // Logique d'ajout (appel service)
    console.log('Nouvel employé:', {
      nom: this.nomComplet,
      email: this.email,
      phone: this.phone,
      poste: this.position,
      departement: this.department,
      localisation: this.localisation
    });


    // Après succès, fermer le popup
    this.closeDialog();
    // Optionnel: rafraîchir la liste
  }



  onEditEmployee(emp: any) {
    console.log('Edition de', emp);
  }

  onViewCalendar(emp: any) {
    console.log('Calendrier de', emp);
  }

  onSuspendEmployee(emp: any) {
    console.log('Suspension de', emp);
  }

  onDeleteEmployee(emp: any) {
    console.log('Suppression de', emp);
    // Logique pour supprimer l'employé de la liste
  }

}
