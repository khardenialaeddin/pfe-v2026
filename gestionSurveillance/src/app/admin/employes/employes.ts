import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { EmployeService } from '../../Services/employe';
import { CardEmp } from '../../shared/components/card-emp/card-emp';
import { switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import { MailService } from '../../mail-service';
import { Employe } from '../../Models/Employe';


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
newEmployeData: any = {};


employes: any[] = [];

  idemploye: string = '';
  ARTtId: string = '';
  docId: string = '';

  showDeleteConfirm: boolean = false;
  employeToDelete: Employe | null = null;


  constructor(private MailService: MailService,
    private router: Router,
    private employeService: EmployeService,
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

  const generatedPassword = this.phone + "IOWATCH";

  const userPayload = {
    username: this.nomComplet.replace(/\s/g, '').toLowerCase(),
    email: this.email,
    password: generatedPassword,
    confirmed: true,
    role: 1,
    fonction:'Employe'
  };

  this.employeService.createUser(userPayload).pipe(
    switchMap((userCreated) => {
      console.log('Utilisateur créé, ID:', userCreated.id);

      this.newEmployeData = {
        nomComplet: this.nomComplet,
        departement: this.department,
        localisation: this.localisation,
        poste: this.position,
        statut: 'Actif',
        phone: this.phone
        // ✅ pas de solde_restants ici, non encore travaillé
      };

      return this.employeService.addEmploye(this.newEmployeData, userCreated.id);
    })
  ).subscribe({
    next: (res) => {
      console.log('Employé créé et lié au compte !', res);
      this.MailService.sendAccountEmail(
        this.email,
        this.nomComplet,
        generatedPassword
      );
      this.loadEmployes();
      this.closeDialog();
    },
    error: (err) => {
      console.error('Erreur création employé:', err);
      // ✅ Logger le détail de l'erreur Strapi
      if (err.error?.error) {
        console.error('Détail Strapi:', err.error.error.message);
      }
    }
  });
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
   this.employeToDelete = emp;
  this.showDeleteConfirm = true;
  }
  
  // Annuler
  cancelDelete() {
    this.showDeleteConfirm = false;
    this.employeToDelete = null;
  }
  
confirmDelete() {
  if (!this.employeToDelete) return;

  const employe = this.employes.find(
    (emp) => emp.id === this.employeToDelete?.id
  );

  if (!employe) {
    console.error('Employé introuvable dans la liste');
    return;
  }

  this.docId = employe.documentId;

  if (!this.docId) {
    console.error('documentId manquant sur l\'employé');
    return;
  }

  // ✅ Récupérer userId AVANT la suppression
  const userId = this.employeToDelete.compte?.id;
  console.log(`Suppression de : ${this.employeToDelete.nomComplet}, userId: ${userId}`);

  // ✅ Supprimer l'employé PUIS le compte utilisateur
  this.employeService.deleteEmploye(this.docId).pipe(
    switchMap(() => {
      console.log('Employé supprimé, suppression du compte...');
      if (userId) {
        return this.employeService.deleteUser(userId);
      } else {
        console.warn('Aucun compte lié à cet employé');
        return of(null); // ✅ import { of } from 'rxjs'
      }
    })
  ).subscribe({
    next: () => {
      console.log('Suppression totale réussie (Employé + Compte)');
      this.loadEmployes();
      this.cancelDelete();
    },
    error: (err) => {
      console.error('Erreur lors de la suppression:', err);
      if (err.error?.error) {
        console.error('Détail Strapi:', err.error.error.message);
      }
      this.loadEmployes();
      this.cancelDelete();
    }
  });
}

   loadEmployes(): void {
  this.employeService.GetAll().subscribe((res) => {
    this.employes = res.data;
    console.log('Nouveau total des employés:', this.employes.length);
  });
}

}
