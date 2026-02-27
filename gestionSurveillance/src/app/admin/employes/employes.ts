import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { EmployeService } from '../../Services/employe';
import { CardEmp } from '../../shared/components/card-emp/card-emp';
import { catchError, switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import { MailService } from '../../mail-service';
import { Employe } from '../../Models/Employe';
import id from '@angular/common/locales/extra/id';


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
soldes: any[] = [];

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

  const generatedPassword = this.phone + "iowatch";

  const userPayload = {
    username: this.nomComplet.replace(/\s/g, '').toLowerCase(),
    email: this.email,
    password: generatedPassword,
    blocked: false,
    confirmed: true,
    role: 1,
    fonction: 'Employe'
  };

  const soldePayload = {
    paye: 18,
    maladie: 6,
    sans_solde: 'illimité'
  };

  let employeCreatedId: number; 

  this.employeService.createUser(userPayload).pipe(
    switchMap((userCreated) => {
      console.log('Utilisateur créé, ID:', userCreated.id);

      this.newEmployeData = {
        nomComplet: this.nomComplet,
        departement: this.department,
        localisation: this.localisation,
        poste: this.position,
        statut: 'Actif',
        phone: this.phone,
      };
      return this.employeService.addEmploye(this.newEmployeData, userCreated.id);
    }),

    switchMap((employeRes) => {
      console.log('Employé créé:', employeRes);
      
      employeCreatedId = employeRes?.data?.id;
      console.log('Employé créé ID:', employeCreatedId, '— création du solde...');

      if (!employeCreatedId) {
        console.warn('ID employé manquant, solde ignoré');
        return of(null);
      }
      console.log('Solde créé pour employé ID:', employeCreatedId , 'soldeData:', soldePayload);
      return this.employeService.createSoldeInitial(employeCreatedId, soldePayload);
      
    })
  ).subscribe({
    next: (res) => {
      console.log('Processus complet : Utilisateur + Employé + Solde créés');
      this.MailService.sendAccountEmail(this.email, this.nomComplet, generatedPassword);
      this.loadEmployes();
      this.closeDialog();
    },
    error: (err) => {
      console.error('Erreur création employé:', err);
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

  const employe = this.employes.find(emp => emp.id === this.employeToDelete?.id);
  const solde = this.soldes.find(s => s.employe?.id === this.employeToDelete?.id);

  if (!employe) {
    console.error("Employé introuvable");
    return;
  }

    console.log("Employé trouvé:", employe);
    console.log("Solde associé:", solde);
    console.log("Démarrage de la suppression pour l'employé ID:", employe);
    console.log("Démarrage de la suppression pour le solde ID:", this.employeToDelete);


  const docId = employe.documentId;
  const userId = employe.compte?.id;
  const soldeId = employe.type_conge?.documentId; 

  console.log(`Démarrage suppression - Employé: ${docId}, User: ${userId}, Solde: ${soldeId}`);

  this.employeService.deleteEmploye(docId).pipe(
    switchMap(() => {
      // Si on a un utilisateur, on le supprime, sinon on passe à la suite
      return userId ? this.employeService.deleteUser(userId) : of(null);
    }),
    switchMap(() => {
      return soldeId ? this.employeService.deleteSolde(soldeId) : of(null);
    }),
    catchError(err => {
      console.error("Erreur dans la chaîne de suppression:", err);
      return of(null);
    })
  ).subscribe({
    next: () => {
      console.log('Suppression totale réussie');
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

   this.employeService.getSoldes().subscribe((res) => {
    this.soldes = res.data;
    console.log('Nouveau total des soldes:', this.soldes.length);
  });


}

}
