import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { EmployeService } from '../../Services/employe';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Chatbot } from '../../chatbot/chatbot';
import { Journee } from '../../Services2/journee';
import { Pause } from '../../Services2/pause';

@Component({
  selector: 'app-pointages',
  imports: [CommonModule,FormsModule,Chatbot],
  templateUrl: './pointages.html',
  styleUrl: './pointages.css',
})
export class Pointages {

    
  employe: any;
  user: any;
  journees: any[] = [];
  loading = false;

  
  // ─── Filtres ───────────────────────────────────────────
  selectedPeriode: 'semaine' | 'mois' | 'custom' = 'mois';
  dateDebut: string = '';
  dateFin:   string = '';

  // ─── Stats ─────────────────────────────────────────────
  totalHeuresSemaine: string = '0h';
  joursComplets:      number = 0;
  pausesCeMois:       number = 0;
  absences:           number = 0;
  
    ToConges(){this.router.navigate(['/employe/conges']);}
  
    ToDashbord() { this.router.navigate(['/employe/dashboard']); }
  
    toRapports(){this.router.navigate(['/employe/rapport']);}
  

  constructor(private PauseService:Pause, 
    private JourneeService: Journee,
    private employeService: EmployeService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}




   ////////////////////log out/////////////////////////////////////////////////////////// 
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
    this.router.navigate(['/login']);
  }

  ///////////////////////////////////////////// ng init //////////////////////////////////////////////////
  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) { this.router.navigate(['/login']); return; }

      this.employeService.getEmployeByEmail(this.user.email).subscribe({
      next: (employe) => {
        this.employe = employe;
        if (this.employe?.id) {
           this.setPeriode('mois');
          this.checkTodayStatus(this.employe.id);
        }
      },
      error: (err) => console.error('Erreur employé:', err)
    });
  }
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

  // ─── Période ───────────────────────────────────────────


  setPeriode(periode: 'semaine' | 'mois' | 'custom') {
    this.selectedPeriode = periode;
    const today = new Date();

    if (periode === 'semaine') {
      const lundi = new Date(today);
      const day   = today.getDay();
      lundi.setDate(today.getDate() - (day === 0 ? 6 : day - 1));
      lundi.setHours(0, 0, 0, 0);
      this.dateDebut = lundi.toISOString().split('T')[0];
      this.dateFin   = today.toISOString().split('T')[0];

    } else if (periode === 'mois') {
      this.dateDebut = new Date(today.getFullYear(), today.getMonth(), 1)
        .toISOString().split('T')[0];
      this.dateFin   = today.toISOString().split('T')[0];
    }

    if (periode !== 'custom') this.chargerHistorique();
  }

  /////////////////récupérer historique/////////////////////////////////////////////////////////////////
  
 getPausesVisibles(pauses: any[]): any[] {
  if (!pauses?.length) return [];
  return pauses.filter(p => p.statut === 'Approuvé' || p.statut === 'Terminé');
}

chargerHistorique() {
  if (!this.employe?.id || !this.dateDebut || !this.dateFin) return;
  this.loading = true;

  const debutIso = `${this.dateDebut}T00:00:00.000Z`;
  const finIso   = `${this.dateFin}T23:59:59.999Z`;

  this.JourneeService.getJourneesByEmployeAndPeriode(
    this.employe.id, debutIso, finIso
  ).subscribe({
    next: (res: any) => {
      const journees = (res.data ?? []).sort((a: any, b: any) =>
        new Date(b.dateDebut).getTime() - new Date(a.dateDebut).getTime()
      );

      // ✅ Journée terminée + pause encore "Approuvé" → corrigée en "Terminé" pour l'affichage
      this.journees = journees.map((journee: any) => {
        if (!journee.dateFin) return journee;
        return {
          ...journee,
          pauses: (journee.pauses ?? []).map((p: any) =>
            p.statut === 'Approuvé' ? { ...p, statut: 'Terminé' } : p
          )
        };
      });

      this.calculerStats();
      this.loading = false;
    },
    error: (err) => {
      console.error('❌ Erreur historique:', err);
      this.loading = false;
    }
  });
}

  // ─── Stats ─────────────────────────────────────────────

  calculerStats() {
    // Heures cette semaine
    const lundi = this.getLundi();
    const journeesSemaine = this.journees.filter(j =>
      new Date(j.dateDebut) >= lundi
    );
    const totalMinSemaine = journeesSemaine.reduce((acc, j) => {
      return acc + this.getDureeMinutes(j.dateDebut, j.dateFin);
    }, 0);
    this.totalHeuresSemaine = this.formatDuree(totalMinSemaine);

    // Jours complets (dateFin renseignée)
    this.joursComplets = this.journees.filter(j => !!j.dateFin).length;

    // Pauses ce mois
    this.pausesCeMois = this.journees.reduce((acc, j) => {
      return acc + (j.pauses?.length ?? 0);
    }, 0);

    // Absences = journées sans dateFin et dateDebut passée
    this.absences = this.journees.filter(j =>
      !j.dateFin && new Date(j.dateDebut) < new Date()
    ).length;
  }

  // ─── Helpers ───────────────────────────────────────────

  getLundi(): Date {
    const d   = new Date();
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
    d.setHours(0, 0, 0, 0);
    return d;
  }

  getDureeMinutes(debut: string, fin: string): number {
    if (!debut || !fin) return 0;
    return Math.floor(
      (new Date(fin).getTime() - new Date(debut).getTime()) / 60000
    );
  }

  formatDuree(minutes: number): string {
    if (!minutes || minutes <= 0) return '--';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}min` : `${h}h`;
  }

  formatHeure(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '--';
    const d    = new Date(dateStr);
    const mois = ['Jan','Fév','Mar','Avr','Mai','Jun',
                   'Jul','Aoû','Sep','Oct','Nov','Déc'];
    const jours = ['Dimanche','Lundi','Mardi','Mercredi',
                   'Jeudi','Vendredi','Samedi'];
    return `${jours[d.getDay()]} ${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
  }

  getBadgeJournee(journee: any): { label: string; css: string } {
    if (!journee.dateFin)       return { label: 'Incomplet', css: 'badge-red'    };
    if (journee.Retard)         return { label: 'Retard',    css: 'badge-yellow' };
    return                             { label: 'Complet',   css: 'badge-green'  };
  }

  getPauseIcon(raison: string): string {
    if (!raison) return 'fa-solid fa-pause';
    const r = raison.toLowerCase();
    if (r.includes('café')     || r.includes('cafe'))   return 'fa-solid fa-mug-hot';
    if (r.includes('déjeuner') || r.includes('repas'))  return 'fa-solid fa-utensils';
    if (r.includes('prière')   || r.includes('priere')) return 'fa-solid fa-hands-praying';
    if (r.includes('cigarette'))                         return 'fa-solid fa-smoking';
    if (r.includes('toilette'))                          return 'fa-solid fa-restroom';
    return 'fa-solid fa-pause';
  }
  
    
}
