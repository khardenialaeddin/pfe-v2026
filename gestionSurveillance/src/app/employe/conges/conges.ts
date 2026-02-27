import { CommonModule, formatDate, isPlatformBrowser } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EmployeService } from '../../Services/employe';
import { CongesService } from '../../Services/conges';
import { switchMap } from 'rxjs/internal/operators/switchMap';
import { of } from 'rxjs';

@Component({
  selector: 'app-conges',
  imports: [CommonModule, FormsModule,HttpClientModule,],
  templateUrl: './conges.html',
  styleUrl: './conges.css',
})
export class CongesEmp {

  
  user: any = {};
  employe: any = {};

  message: string = '';

  searchTerm: string = '';
  currentFilter: string = 'Tous';
   
  selectedFile: File | null = null;

  conges:any[] = [];

  displayModal: boolean = false;
  type: string = '';
  datedebut: string = '';
  motif: string = '';
  datefin: string = '';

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

  ToDashbord(){this.router.navigate(['/employe/dashboard']);}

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
    this.displayModal = true;
  }

  closeDialog() {
    this.displayModal = false;
    this.resetForm();
  }

  resetForm() {
    this.type = '';
    this.datedebut = '';
    this.motif = '';
    this.datefin='';
    this.selectedFile = null;
    this.message = '';
  }

  closeDialogOnOverlay(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closeDialog();
    }
  }

saveConge() {
  // 1. Contrôles de base
  if (!this.employe?.type_conge) {
    this.message = "❌ Erreur : Profil de congé introuvable.";
    return;
  }
  if (!this.datedebut || !this.datefin) {
    this.message = "⚠️ Veuillez sélectionner les dates.";
    return;
  }

  // 2. Calcul de la durée
  const debut = new Date(this.datedebut + 'T00:00:00');
  const fin = new Date(this.datefin + 'T00:00:00');
  if (fin < debut) {
    this.message = "⚠️ La date de fin ne peut pas être antérieure au début.";
    return;
  }
  const duree = Math.round((fin.getTime() - debut.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  // 3. Logique de bascule automatique
  let finalType = this.type;
  if (this.type === 'maladie' && !this.selectedFile) {
    finalType = 'paye';
  }

  // 4. Vérification prévisionnelle
  const nPaye = Number(this.employe.type_conge.paye);
  const nMaladie = Number(this.employe.type_conge.maladie);

  if (finalType === 'paye' && duree > nPaye) {
    this.message = `🚫 Solde payé insuffisant (${duree}j demandés, ${nPaye}j dispos).`;
    return;
  }

  // 5. Payload
  this.message = "⏳ Envoi de votre demande...";

  const dataPayload = {
    type: finalType,
    dateDebut: this.datedebut,
    dateFin: this.datefin,
    raison: this.motif || 'Demande de congé',
    statut: 'En attente',
    dateDemande: formatDate(new Date(), 'yyyy-MM-dd', 'en-US'),
    employe: this.employe.id
  };

  // 6. Envoi : on crée d'abord le congé (JSON), puis on upload le justificatif si besoin
  this.congesService.createConge(dataPayload).pipe(
    switchMap((res) => {
      const congeId = res?.data?.id;

      if (finalType === 'maladie' && this.selectedFile && congeId) {
        return this.congesService.uploadJustificatif(congeId, this.selectedFile);
      }

      return of(null);
    })
  ).subscribe({
    next: () => {
      this.message = (finalType === 'paye' && this.type === 'maladie')
        ? "✅ Enregistré en Congé Payé (justificatif manquant)."
        : "✅ Demande envoyée avec succès !";
      
      this.loadUserInfos();
      this.selectedFile = null; 
      setTimeout(() => this.closeDialog(), 1000); 
    },
    error: (err) => {
      console.error('Erreur Strapi:', err);
      this.message = "❌ Erreur : " + (err.error?.error?.message || "L'envoi a échoué.");
    }
  });
}

onFileSelected(event: any) {
  this.selectedFile = event.target.files[0];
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


  getMessageClass() {
    if (this.message.includes('✅') || this.message.includes('succès')) return 'msg-success';
    if (this.message.includes('⚠️') || this.message.includes('🚫') || this.message.includes('Erreur') || this.message.includes('insuffisant')) return 'msg-error';
    return 'msg-info'; // Pour le message "⏳ Traitement..."
  }
  
  // Retourne l'icône Bootstrap selon le type
  getMessageIcon() {
    if (this.message.includes('✅')) return 'bi bi-check-circle-fill';
    if (this.message.includes('🚫') || this.message.includes('Erreur')) return 'bi bi-x-octagon-fill';
    if (this.message.includes('⚠️')) return 'bi bi-exclamation-triangle-fill';
    return 'bi bi-info-circle-fill';
  }



 loadUserInfos() {
  const employeEmail = this.user.email;

  this.employeService.getEmployeByEmail(employeEmail).subscribe({
    next: (employe) => {
      console.log('Employé trouvé:', employe);
      this.employe = employe;
      if (this.employe?.id) {
        this.fetchConges(this.employe.id);
      }
    },
    error: (err) => {
      console.error('Erreur lors de la récupération de l\'employé:', err);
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

// Calcule la somme des jours pour toutes les demandes approuvées
getJoursApprouvesCount(): number {
  if (!this.conges) return 0;
  
  return this.conges
    .filter(c => c.statut === 'Approuvé')
    .reduce((acc, c) => {
      const debut = new Date(c.dateDebut);
      const fin = new Date(c.dateFin);
      const diff = Math.round((fin.getTime() - debut.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      return acc + diff;
    }, 0);
}

// Retourne l'emoji selon le type de congé
getTypeEmoji(type: string): string {
 return '👤';
}

// Gère la couleur de la bordure gauche de la carte
getStatusBorderClass(statut: string): string {
  switch (statut) {
    case 'Approuvé': return 'border-success';
    case 'Refusé': return 'border-danger';
    default: return 'border-pending';
  }
}

// Fonctions déjà présentes mais vérifie la cohérence des noms
calculateDuration(debut: string, fin: string): number {
  const d = new Date(debut);
  const f = new Date(fin);
  return Math.round((f.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

getStatusClass(statut: string) {
  if (statut === 'Approuvé') return 'badge-success';
  if (statut === 'Refusé') return 'badge-danger';
  return 'badge-primary';
}

getStatusIcon(statut: string) {
  if (statut === 'Approuvé') return 'bi bi-check-circle';
  if (statut === 'Refusé') return 'bi bi-x-circle';
  return 'bi bi-clock-history';
}


// Change le filtre actif
setFilter(filter: string) {
  this.currentFilter = filter;
}

// Getter qui retourne uniquement les congés correspondant à la recherche et au filtre
get filteredConges() {
  if (!this.conges) return [];

  return this.conges.filter(conge => {
    // On extrait les attributs pour simplifier le code
    const attr = conge.attributes;
    
    // 1. Filtrage par statut (onglet)
    const matchesFilter = this.currentFilter === 'Tous' || attr.statut === this.currentFilter;

    // 2. Filtrage par texte (recherche)
    const searchLower = this.searchTerm.toLowerCase();
    const matchesSearch = 
      attr.type.toLowerCase().includes(searchLower) || 
      (attr.raison && attr.raison.toLowerCase().includes(searchLower));

    return matchesFilter && matchesSearch;
  });
}




fetchConges(id: number) {
  this.congesService.getCongesByEmploye(id).subscribe({
    next: (res: any) => {
      console.log('Congés trouvés:', res);
      this.conges = res.data;
    },
    error: (err) => {
      console.error('Erreur lors de la récupération des congés:', err);
    }
  });
}


}
