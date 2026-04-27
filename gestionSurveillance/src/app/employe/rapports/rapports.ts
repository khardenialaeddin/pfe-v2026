import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { Rapport } from '../../Services2/rapport';
import { EmployeService } from '../../Services/employe';
import { Router } from '@angular/router';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Chatbot } from '../../chatbot/chatbot';
import { forkJoin, switchMap } from 'rxjs';
import { Journee } from '../../Services2/journee';
import { Affectation } from '../../Services/affectation';
import { Pause } from '../../Services2/pause';
import { NotifDrawer } from '../../notif-drawer/notif-drawer';



@Component({
  selector: 'app-rapports',
  imports: [CommonModule,FormsModule,Chatbot,NotifDrawer],
  templateUrl: './rapports.html',
  styleUrl: './rapports.css',
})
export class Rapports {
 

  employe: any;
  user: any;
  loading = false;

   // ─── Variables modal ───────────────────────────────────
  displayRapportModal = false;
  projetsRapport: { projetId: string, description: string, heures: number }[] = [];
  selectedJourneeId: string  = '';
  journeesSansRapport: any[] = [];


  // ─── Données ───────────────────────────────────────────
  rapports: any[]         = []; // liste complète
  rapportsFiltres: any[]  = []; // liste après filtres
  rapportOuvert: any      = null; // rapport dont le détail est affiché

  // ─── Stats ─────────────────────────────────────────────
  totalRapports:   number = 0;
  heuresCeMois:    string = '0h';
  moyenneParJour:  string = '0h';

  // ─── Filtres ───────────────────────────────────────────
  searchText:      string = '';
  selectedMois:    string = '';
  selectedProjet:  string = '';
  moisDisponibles: any[]  = [];
  projetsDisponibles: any[] = [];
  drawerOpen  : boolean = false;
  unreadCount : number  = 0;


  constructor(private PauseService:Pause,
    private AffectationService:Affectation,
    private JourneeService:Journee, 
    private rapportService: Rapport,
    private employeService: EmployeService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

   ToConges(){this.router.navigate(['/employe/conges']);}

  toPointages(){this.router.navigate(['/employe/pointage']);}

  ToDashbord() { this.router.navigate(['/employe/dashboard']); }


 

  
/////////////////////////////////////////////////// logout /////////////////////////////////////////////////

currentJournee: any = null;
  pauseEnCours: boolean = false;
  showLogoutToast: boolean = false;
  logoutMessage: string = '';
  logoutBlocked: boolean = false;

logout() {
  if (!isPlatformBrowser(this.platformId)) return;

  // Si aucune journée n'est commencée, on peut déconnecter directement
  if (!this.currentJournee) {
    this.executerLogout();
    return;
  }

  const journeeId = this.currentJournee.id;

  // On vérifie d'abord les pauses via le service
  this.PauseService.getPausesByJournee(journeeId).subscribe({
    next: (res: any) => {
      const pauses = res.data || [];
      const now = new Date();

      // 1️⃣ Vérification de la pause active
      const pauseActive = pauses.find((p: any) => {
        const attrs = p;
        return attrs.statut === 'Approuvé' && new Date(attrs.dateFin) > now;
      });

      if (pauseActive) {
        this.triggerToast(' Terminez votre pause avant de vous déconnecter.');
        return; // On arrête ici
      }

      // 2️⃣ Vérification de la journée active (Pointage sortie)
      // Attention : on vérifie les attributs de currentJournee
      const journeeAttrs = this.currentJournee.attributes || this.currentJournee;
      
      if (!journeeAttrs.dateFin) {
        this.triggerToast(' Pointez votre sortie avant de vous déconnecter.');
        return; 
      }

      this.executerLogout();
    },
    error: (err) => {
      console.error('Erreur lors de la vérification des pauses', err);
      this.triggerToast('Erreur de vérification. Veuillez réessayer.');
    }
  });
}

  triggerToast(msg: string) {
    this.logoutMessage = msg;
    this.showLogoutToast = true;
    setTimeout(() => this.showLogoutToast = false, 3500);
  }

  executerLogout() {
    localStorage.removeItem('user');
    localStorage.removeItem('jwt');
    localStorage.removeItem('employe_theme');
    this.router.navigate(['/login']);
  }

//////////////////////////////////////////// ng on init ///////////////////////////////////////////////
  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) { this.router.navigate(['/login']); return; }

     this.employeService.getEmployeByEmail(this.user.email).subscribe({
          next: (employe) => {
            this.employe = employe;

         if (this.employe?.id) {
          console.log("Employé chargé :", this.employe);
            this.chargerRapports(); // Appel de la fonction pour remplir la liste
          this.checkTodayStatus(this.employe.id);
        }
          },
        error: (err) => console.error('❌ Erreur chargement employé:', err)
      });
    }
  }

  getUserInitials(): string {
  return (this.employe?.nomComplet ?? '')
    .split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
}

   checkTodayStatus(employeId: number) {
    const now = new Date();
    // Format local YYYY-MM-DD pour éviter les décalages ISO
    const today = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
    
    this.JourneeService.getTodayPointage(employeId, today).subscribe({
      next: (res) => {
        this.currentJournee = res;
        console.log('Pointage actuel chargé:', this.currentJournee);
      },
      error: (err) => console.error('Erreur pointage:', err)
    });
  }

  // ─── Chargement ────────────────────────────────────────

 chargerRapports() {
  if (!this.employe?.id) return;
  this.loading = true;

  // ✅ Étape 1 : toutes les journées de l'employé
  this.JourneeService.getJourneesByEmployeAndPeriode(
    this.employe.id,
    '2000-01-01T00:00:00.000Z',
    '2099-12-31T23:59:59.999Z'
  ).subscribe({
    next: (res: any) => {
      const journees: any[] = res.data ?? [];
      console.log('📅 Journées trouvées :', journees.length);

      // ✅ Étape 2 : garder uniquement les journées qui ont un rapport
      const journeesAvecRapport = journees.filter(j => j.rapport !== null);
      console.log('📋 Journées avec rapport :', journeesAvecRapport.length);

      if (journeesAvecRapport.length === 0) {
        this.rapports        = [];
        this.rapportsFiltres = [];
        this.calculerStats();
        this.loading = false;
        return;
      }

      // ✅ Étape 3 : charger chaque rapport avec ses lignes + projets
      const rapports$ = journeesAvecRapport.map(j =>
        this.rapportService.getRapportById(j.rapport.documentId)
      );

      forkJoin(rapports$).subscribe({
        next: (results: any[]) => {
          this.rapports = results
            .map((r: any) => r.data)
            .filter(Boolean)
            .map((rapport: any, index: number) => ({
              ...rapport,
              // ✅ Enrichir le rapport avec les infos de la journée
              journeeInfo: journeesAvecRapport[index]
            }))
            .sort((a: any, b: any) =>
              new Date(b.DateRapport).getTime() - new Date(a.DateRapport).getTime()
            );

          console.log('✅ Rapports chargés :', this.rapports);
          this.extraireOptions();
          this.appliquerFiltres();
          this.calculerStats();
          this.loading = false;
        },
        error: (err) => {
          console.error('❌ Erreur chargement rapports détaillés:', err);
          this.loading = false;
        }
      });
    },
    error: (err) => {
      console.error('❌ Erreur chargement journées:', err);
      this.loading = false;
    }
  });
}

/////////////////////////////////////////////////filtre ////////////////////////////////////////////////////

  // ─── Options filtres ───────────────────────────────────

  extraireOptions() {
    const moisSet   = new Set<string>();
    const projetSet = new Set<string>();

    this.rapports.forEach(r => {
      // Mois
      if (r.DateRapport) {
        const d    = new Date(r.DateRapport);
        const key  = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
        if (!moisSet.has(key)) {
          moisSet.add(key);
          this.moisDisponibles.push({ key, label });
        }
      }
      // Projets depuis les lignes
      const lignes = r.ligne_rapports ?? r.lignes_rapports ?? [];
      lignes.forEach((l: any) => {
        const titre = l.projet?.titre;
        if (titre && !projetSet.has(titre)) {
          projetSet.add(titre);
          this.projetsDisponibles.push({ id: l.projet.id, titre });
        }
      });
    });
  }

  // ─── Filtres ───────────────────────────────────────────

  appliquerFiltres() {
    this.rapportsFiltres = this.rapports.filter(r => {
      // Filtre recherche texte
      if (this.searchText.trim()) {
        const search = this.searchText.toLowerCase();
        const lignes = r.ligne_rapports ?? r.lignes_rapports ?? [];
        const matchDate   = this.formatDateComplete(r.DateRapport).toLowerCase().includes(search);
        const matchProjet = lignes.some((l: any) =>
          l.projet?.titre?.toLowerCase().includes(search) ||
          l.description?.toLowerCase().includes(search)
        );
        if (!matchDate && !matchProjet) return false;
      }

      // Filtre mois
      if (this.selectedMois) {
        const d   = new Date(r.DateRapport);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (key !== this.selectedMois) return false;
      }

      // Filtre projet
      if (this.selectedProjet) {
        const lignes = r.ligne_rapports ?? r.lignes_rapports ?? [];
        const hasProjet = lignes.some((l: any) =>
          String(l.projet?.id) === this.selectedProjet
        );
        if (!hasProjet) return false;
      }

      return true;
    });
  }

/////////////////////////////////////// statistiques //////////////////////////////////////////////////

  // ─── Stats ─────────────────────────────────────────────

  calculerStats() {
    this.totalRapports = this.rapports.length;

    // Heures ce mois
    const now         = new Date();
    const moisCourant = now.getMonth();
    const annee       = now.getFullYear();

    const rapportsMois = this.rapports.filter(r => {
      const d = new Date(r.DateRapport);
      return d.getMonth() === moisCourant && d.getFullYear() === annee;
    });

    const totalHeuresMois = rapportsMois.reduce((acc, r) => {
      return acc + this.getTotalHeures(r);
    }, 0);

    this.heuresCeMois = this.formatHeures(totalHeuresMois);

    // Moyenne par jour (sur tous les rapports)
    if (this.rapports.length > 0) {
      const totalH = this.rapports.reduce((acc, r) => acc + this.getTotalHeures(r), 0);
      this.moyenneParJour = this.formatHeures(totalH / this.rapports.length);
    }
  }


  ///////////////////////////////////////////// liste des rapports ////////////////////////////////////

  // ─── Toggle détail rapport ─────────────────────────────

  toggleRapport(rapport: any) {
    this.rapportOuvert = this.rapportOuvert?.id === rapport.id ? null : rapport;
  }

  isOuvert(rapport: any): boolean {
    return this.rapportOuvert?.id === rapport.id;
  }

  // ─── Helpers ───────────────────────────────────────────

  getLignes(rapport: any): any[] {
    return rapport.ligne_rapports ?? rapport.lignes_rapports ?? [];
  }

  getTotalHeures(rapport: any): number {
    return this.getLignes(rapport).reduce((acc: number, l: any) => {
      return acc + (l.heuresTravaille ?? 0);
    }, 0);
  }

  getNbProjets(rapport: any): number {
    return this.getLignes(rapport).length;
  }

  formatHeures(h: number): string {
    if (!h || h <= 0) return '0h';
    const heures  = Math.floor(h);
    const minutes = Math.round((h - heures) * 60);
    return minutes > 0 ? `${heures}h ${minutes}min` : `${heures}h`;
  }

  formatDateComplete(dateStr: string): string {
    if (!dateStr) return '--';
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day    : 'numeric',
      month  : 'long',
      year   : 'numeric'
    });
  }

  formatDateCourte(dateStr: string): string {
    if (!dateStr) return '--';
    const d    = new Date(dateStr);
    const mois = ['Jan','Fév','Mar','Avr','Mai','Jun',
                   'Jul','Aoû','Sep','Oct','Nov','Déc'];
    return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
  }



  ////////////////// générer rapport /////////////////////////////////////////////////////


// ─── Ouvrir modal ──────────────────────────────────────
openRapportDialog() {
  this.projetsRapport     = [{ projetId: '', description: '', heures: 0 }];
  this.selectedJourneeId  = '';
  this.displayRapportModal = true;

  this.chargerProjetsDisponibles();
  this.chargerJourneesSansRapport(); // ✅ charger les journées disponibles
}


// ─── Charger journées sans rapport ────────────────────
chargerJourneesSansRapport() {
  if (!this.employe?.id) return;

  this.JourneeService.getJourneesByEmployeAndPeriode(
    this.employe.id,
    '2000-01-01T00:00:00.000Z',
    '2099-12-31T23:59:59.999Z'
  ).subscribe({
    next: (res: any) => {
      const journees = res.data ?? [];

      this.journeesSansRapport = journees
        .filter((j: any) => j.dateFin !== null && j.rapport === null)
        .sort((a: any, b: any) =>
          new Date(b.dateDebut).getTime() - new Date(a.dateDebut).getTime()
        );

      console.log('📅 Journées sans rapport :', this.journeesSansRapport.length);
    },
    error: (err) => console.error('❌ Erreur journées:', err)
  });
}

// ─── Quand l'employé change de journée sélectionnée ───
onJourneeChange() {
  console.log('📅 Journée sélectionnée :', this.selectedJourneeId);
}

// ─── Soumettre rapport ─────────────────────────────────
submitRapportStandalone() {
  // ✅ Validation journée sélectionnée
  if (!this.selectedJourneeId) {
    alert('Veuillez sélectionner une journée.');
    return;
  }

  // ✅ Validation lignes rapport
  const invalid = this.projetsRapport.some(
    p => !p.projetId || !p.description || !p.heures
  );
  if (invalid) {
    alert('Veuillez remplir tous les champs pour chaque projet.');
    return;
  }

  // ✅ Validation deadline projets
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const projetDepasse = this.projetsRapport.some(p => {
    const projet = this.projetsDisponibles.find((d: any) => d.id == p.projetId);
    if (!projet?.datelimite) return false;
    return new Date(projet.datelimite) < today;
  });
  if (projetDepasse) {
    alert('❌ Un ou plusieurs projets ont une deadline dépassée.');
    return;
  }

  this.rapportService.createRapport({
    journee    : this.selectedJourneeId,  // ✅ journée choisie par l'employé
    DateRapport: new Date().toISOString()
  }).pipe(
    switchMap((rapportRes: any) => {
      const rapportId = rapportRes.data.id;
      const lignes$   = this.projetsRapport.map(p =>
        this.rapportService.createLigneRapport({
          description    : p.description,
          heuresTravaille: p.heures,
          projet         : p.projetId,
          rapport        : rapportId
        })
      );
      return forkJoin(lignes$);
    })
  ).subscribe({
    next: () => {
      console.log('✅ Rapport soumis avec succès');
      this.closeRapportDialog();
      this.chargerRapports(); // ✅ Rafraîchir la liste
    },
    error: (err) => console.error('❌ Erreur soumission rapport:', err)
  });
}

closeRapportDialog() {
  this.displayRapportModal = false;
  this.projetsRapport = [];
}

closeRapportDialogOnOverlay(event: any) {
  if (event.target.classList.contains('rapport-overlay')) {
    this.closeRapportDialog();
  }
}

formatDeadline(dateStr: string): string {
  if (!dateStr) return 'Aucune échéance';
  const d    = new Date(dateStr);
  const mois = ['Jan','Fév','Mar','Avr','Mai','Jun',
                 'Jul','Aoû','Sep','Oct','Nov','Déc'];
  return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
}

addProjet() {
  this.projetsRapport.push({ projetId: '', description: '', heures: 0 });
}

removeProjet(index: number) {
  this.projetsRapport.splice(index, 1);
}

// ✅ Séparé de getTotalHeures(rapport) qui prend un rapport en paramètre
getTotalHeuresForm(): number {
  return this.projetsRapport.reduce((total, p) => total + (p.heures || 0), 0);
}

// ─── Charger projets disponibles ──────────────────────
chargerProjetsDisponibles() {
  if (!this.employe?.id) return;

  this.AffectationService.getAffectationsByEmp(this.employe.id).subscribe({
    next: (res: any) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // ✅ Uniquement les projets dont la deadline n'est pas dépassée
      this.projetsDisponibles = res.data
        .map((a: any) => a.projet)
        .filter((p: any) => {
          if (!p?.datelimite) return true;
          return new Date(p.datelimite) >= today;
        });
    },
    error: (err) => console.error('❌ Erreur projets:', err)
  });
}


}
