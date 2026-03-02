import { isPlatformBrowser } from '@angular/common';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { EmployeService } from '../../Services/employe';
import { CongesService } from '../../Services/conges';
import { switchMap } from 'rxjs/internal/operators/switchMap';
import { of } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-conges',
  imports: [CommonModule,FormsModule],
  templateUrl: './conges.html',
  styleUrl: './conges.css',
})
export class Conges {
  
  user: any = {};
  employes: any[] = [];
  selectedDemande:any;
  commentaireAdmin:string='';

  conge:any;
  nom:any;
  jours:any
  modeAction: 'approuver' | 'refuser' | null = null;

  message: string = '';

  displayModal: boolean = false;

  type: string = 'paye';

  searchTerm: string = '';
  currentFilter: string = 'Tous';

  conges:any[] = [];


  constructor(private employeService: EmployeService,private congesService: CongesService,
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


   ToEmployee(){this.router.navigate(['/admin/employes']);}

  ToSurveillance(){}

  ToDashbord(){this.router.navigate(['/admin/dashboard']);}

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
      this.loadUserInfos();


    }
  
  }


 loadUserInfos() {
  this.employeService.GetAll().subscribe({
    next: (response) => {
      this.employes = response.data; 
      console.log("Employés chargés :", this.employes);
    },
    error: (err) => console.error(err)
  });

   this.congesService.getConges().subscribe({
    next: (res: any) => {
      console.log('Congés trouvés:', res);
      this.conges = res.data;
    },
    error: (err) => {
      console.error('Erreur lors de la récupération des congés:', err);
    }
  });



}

// Compte les demandes avec le statut 'En attente'
getEnAttenteCount(): number {
  return this.conges ? this.conges.filter(c => c.statut === 'En attente').length : 0;
}

// Compte les demandes avec le statut 'Approuvé'
getApprouvesCount(): number {
  return this.conges ? this.conges.filter(c => c.statut === 'Approuvé').length : 0;
}


// Compte les demandes avec le statut 'réfusé'
getRefusesCount(): number {
  return this.conges ? this.conges.filter(c => c.statut === 'Réfusé').length : 0;
}

  closeDialog() {
    this.displayModal = false;
  }

  closeDialogOnOverlay(event: MouseEvent) {
    this.displayModal = false;
  }

  stopPropagation(event: MouseEvent) {
    event.stopPropagation();
  }


openDialog(conge: any, mode: 'approuver' | 'refuser') {
  this.selectedDemande = conge;
  this.modeAction = mode;
  
  this.nom = conge.employe?.nomComplet;
  this.jours = this.calculerJours(conge.dateDebut, conge.dateFin);
  
  this.displayModal = true;
  this.commentaireAdmin = ''; 
}

confirmer() {
  if (this.modeAction === 'approuver') {
    this.confirmApprouver();
  } else if (this.modeAction === 'refuser') {
    this.confirmRefuser();
  }
}

confirmApprouver() {
  if (!this.selectedDemande || !this.selectedDemande.employe) return;

  const employeComplet = this.employes.find((e: any) => e.id === this.selectedDemande.employe.id);

  if (!employeComplet || !employeComplet.type_conge) {
    alert("Erreur : Impossible de récupérer le solde de l'employé.");
    return;
  }

  const typeConge = this.selectedDemande.type; 
  const nbJours = this.jours;
  const soldeId = employeComplet.type_conge.documentId || employeComplet.type_conge.id;

  // 2. Mise à jour du statut du congé d'abord
  const congePayload = {
    data: {
      statut: 'Approuvé',
      commentaire_admin: this.commentaireAdmin
    }
  };

  this.congesService.updateConge(this.selectedDemande.documentId, congePayload).subscribe({
    next: () => {
      if (typeConge !== 'sans-solde' && employeComplet.type_conge[typeConge] !== undefined) {
        
        const nouveauSoldeValue = employeComplet.type_conge[typeConge] - nbJours;

        const soldeData = { [typeConge]: nouveauSoldeValue };

        this.employeService.updateSolde(soldeId, soldeData).subscribe({
          next: () => {
            employeComplet.type_conge[typeConge] = nouveauSoldeValue;
            this.refreshLocalData('Approuvé');
          }
        });
      } else {
        this.refreshLocalData('Approuvé');
      }
    },
    error: (err) => console.error("Erreur lors de l'approbation", err)
  });
}


confirmRefuser() {

   if (!this.selectedDemande || !this.selectedDemande.employe) return;


  const congePayload = {
    data: {
      statut: 'Réfusé',
      commentaire_admin: this.commentaireAdmin
    }
  };

  this.congesService.updateConge(this.selectedDemande.documentId, congePayload).subscribe({
    next: () => this.refreshLocalData('Réfusé'),
    error: (err) => console.error("Erreur lors du refus", err)
  });
}

private refreshLocalData(nouveauStatut: string) {
  this.selectedDemande.statut = nouveauStatut;
  this.selectedDemande.commentaire_admin = this.commentaireAdmin;
  this.selectedDemande.updatedAt = new Date().toISOString();
  this.displayModal = false;
}

calculerJours(debut: string, fin: string): number {
  if (!debut || !fin) return 0;
  const d1 = new Date(debut);
  const d2 = new Date(fin);
  const diff = Math.abs(d2.getTime() - d1.getTime());
  return Math.ceil(diff / (1000 * 60 * 60 * 24)) + 1; 
}

// Pour le téléchargement, Strapi stocke les URLs relatives
getAttachmentUrl(url: string): string {
  return `http://localhost:1337${url}`;
}



}

