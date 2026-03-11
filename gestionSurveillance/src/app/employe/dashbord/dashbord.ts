import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { EmployeService } from '../../Services/employe';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { FormsModule } from '@angular/forms';
import { MessageService } from '../../Services2/message';
import { Chatbot } from '../../chatbot/chatbot';
import { Journee } from '../../Services2/journee';
import { Projects } from '../../Services/projects';
import { Affectation } from '../../Services/affectation';
import { forkJoin, of, switchMap } from 'rxjs';
import { Rapport } from '../../Services2/rapport';
import { Pause } from '../../Services2/pause';
import { SocketService } from '../../Services2/socket-service';

// Enregistrer les données de la langue française
registerLocaleData(localeFr, 'fr-FR');

@Component({
  selector: 'app-dashbord',
  imports: [CommonModule, RouterModule,FormsModule,Chatbot],
  templateUrl: './dashbord.html',
  styleUrl: './dashbord.css',
})
export class DashbordEmp {

  currentJournee: any = null;
  resetTimeout: any;
  workingTime: string = '00:00:00';
  workInterval: any;
  currentTime: Date = new Date();
  timeInterval: any;
  pauseInterval:any;
  employe: any;
  user: any;

  description:any;
  heures:any;

  today: Date = new Date();

  displayContactModal = false;
  sujet = '';
  priority = 'Moyenne';
  messageContent = '';

  arriveToast: boolean = false;
  sortirToast: boolean = false;

  displayRapportModal = false;
  projetsRapport: { projetId: string, description: string, heures: number }[] = [];
  projetsDisponibles: any[] = [];

  projetsAfectes: any[] = [];
  rapportsParProjet: { [projetId: string]: any[] } = {};

  displayPauseModal = false;
  raisonPause: string = '';
  dureePause: number = 0;
  autreRaisonTexte: string = '';
  soldePause: any = null;

  pauseEnCours: any = null;
  pauseRestant:any


  constructor(private SocketService:SocketService,
    private PauseService:Pause ,
    private rapportService:Rapport,
    private AffectationService:Affectation,
    private ProjectService:Projects,
    private JourneeService:Journee,
    private messageService:MessageService,
    private employeService: EmployeService,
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

  
  ToConges(){this.router.navigate(['/employe/conges']);}

  toPointages(){this.router.navigate(['/employe/pointage']);}

  toRapports(){this.router.navigate(['/employe/rapport']);}


   ////////////////////log out/////////////////////////////////////////////////////////// 
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

  ///////////// ngOninit /////////////////////////////////////////////////////////////////

ngOnInit() {
  if (isPlatformBrowser(this.platformId)) {
    const userData = localStorage.getItem('user');
    this.user = userData ? JSON.parse(userData) : null;

    if (!this.user) {
      this.router.navigate(['/login']);
      return;
    }

    this.timeInterval = setInterval(() => {
      this.currentTime = new Date();
    }, 1000);

    this.employeService.getEmployeByEmail(this.user.email).subscribe({
      next: (employe) => {
        this.employe = employe;

        if (this.employe && this.employe.id) {
          this.checkCurrentPointage(this.employe.id);
          this.resetJourneeAtMidnight();
          this.loadProjetsAfectes();
        }
      },
      error: (err) => console.error('❌ Erreur chargement employé:', err)
    });
  }
}


ngOnDestroy() {
  if (this.timeInterval)  clearInterval(this.timeInterval);
  if (this.workInterval)  clearInterval(this.workInterval);
  if (this.pauseInterval) clearInterval(this.pauseInterval);  
  if (this.resetTimeout)  clearTimeout(this.resetTimeout);
}

resetJourneeAtMidnight() {
  const now = new Date();
  const nextReset = new Date();
  nextReset.setHours(7, 0, 0, 0);
  if (now >= nextReset) nextReset.setDate(nextReset.getDate() + 1);

  const ms = nextReset.getTime() - now.getTime();
 const journeeId = this.currentJournee?.documentId;
  this.resetTimeout = setTimeout(() => {
    
    if (this.currentJournee && !this.currentJournee.dateFin) {
      const dateOubli = new Date(this.currentJournee.dateDebut);
      const dateFin18h = new Date(dateOubli);
      dateFin18h.setHours(18, 0, 0, 0);

      console.warn('⚠️ Sortie oubliée détectée — clôture automatique à 18h00');

      this.JourneeService.updateJournee(journeeId, {
        dateFin: dateFin18h.toISOString()
      }).subscribe({
        next: () => console.log('✅ Journée clôturée automatiquement à 18h00'),
        error: (err) => console.error('❌ Erreur clôture automatique:', err)
      });
    }

    // Reset local state
    this.currentJournee = null;
    this.pauseEnCours = null;
    this.workingTime = '00:00:00';
    clearInterval(this.workInterval);
    // Relancer pour le prochain cycle
    this.resetJourneeAtMidnight();

  }, ms);
}

checkCurrentPointage(employeId: any) {
  if (!employeId) return;

  const today = new Date().toISOString().split('T')[0];

  this.JourneeService.getTodayPointage(employeId, today).subscribe({
    next: (res) => {
      this.currentJournee = res;
      this.soldePause = this.currentJournee?.soldes_pause
      console.log(this.currentJournee);
      if (this.currentJournee) {
        if (!this.currentJournee.dateFin) {
          this.startWorkTimer(new Date(this.currentJournee.dateDebut));
          this.checkPauseEnCours();
        }
      }
    },
    error: (err) => console.error('❌ Erreur vérification pointage:', err)
  });
}

checkPauseEnCours() {
  if (!this.currentJournee) return;

  const journeeId = this.currentJournee.id;
  this.PauseService.getPausesByJournee(journeeId).subscribe({
    next: (res: any) => {
      const pauses = res.data;
      console.log(pauses);
      this.pauseEnCours = pauses.find((p: any) =>
        p.statut === 'Approuvé' && new Date(p.dateFin) > new Date()
      ) ?? null;
      console.log('⏸ Pause en cours :', this.pauseEnCours);
    },
    error: (err) => console.error('❌ Erreur pause en cours:', err)
  });
}



// Compteur dynamique du temps de travail
startWorkTimer(startTime: Date) {
  if (this.workInterval) clearInterval(this.workInterval);
  
  this.workInterval = setInterval(() => {
    const now = new Date().getTime();
    const diff = Math.floor((now - startTime.getTime()) / 1000);
    
    const h = Math.floor(diff / 3600).toString().padStart(2, '0');
    const m = Math.floor((diff % 3600) / 60).toString().padStart(2, '0');
    const s = Math.floor(diff % 60).toString().padStart(2, '0');
    
    this.workingTime = `${h}:${m}:${s}`;
  }, 1000);
}


/**********dialogue de messagerie **************************************************** */


showContactDialog() {
  this.displayContactModal = true;
}

closeContactDialog() {
  this.displayContactModal = false;
  this.sujet = '';
  this.messageContent = '';
}

closeContactDialogOnOverlay(event: any) {
  if (event.target.classList.contains('modal-overlay')) {
    this.closeContactDialog();
  }
}
sendAdminMessage() {

  this.employeService.GetAdmin().subscribe({
    next: (users) => {
      if (users && users.length > 0) {
        const admin = users[0];

        const messagePayload = {
          sujet: this.sujet,
          contenu: this.messageContent,
          priorite: this.priority.toLowerCase(),
          dateEnvoi: new Date().toISOString(),
          expediteur: this.employe.compte.documentId
        };
        console.log(messagePayload);

        this.messageService.createMessage(messagePayload).subscribe({
          next: (res) => {
            console.log("suceess");
            const createdMessageId = res.data.id;
            console.log(res.data);

            const destinatairePayload = {
              estLu: false,
              message: createdMessageId,
              destinataire: admin.id
            };
            console.log(destinatairePayload);
            this.messageService.createDestinataireMessage(destinatairePayload).subscribe({
              next: () => {
                console.log("Succès : Message envoyé à l'admin", admin.username);
                this.closeContactDialog();
                this.resetForm();
              },
              error: (err) => console.error("Erreur lien destinataire", err)
            });
          },
          error: (err) => console.error("Erreur création message", err)
        });
      } else {
        console.error("Aucun administrateur trouvé avec la fonction 'Admin'");
      }
    },
    error: (err) => console.error("Erreur récupération Admin", err)
  });
}

// Pour vider les champs après l'envoi
resetForm() {
  this.sujet = '';
  this.messageContent = '';
  this.priority = 'Moyenne';
}


setQuickMessage(text: string) {
  this.sujet = text;
  switch (text) {
    case 'Problème technique':
      this.messageContent = "Je rencontre un problème technique qui m'empêche de travailler correctement.";
      break;
    
    case 'Question urgente':
      this.messageContent = "J'ai une question urgente concernant le projet en cours.";
      break;
    
    case "Besoin d'assistance":
      this.messageContent = "J'aurais besoin d'assistance pour continuer mon travail.";
      break;
    
    case 'Mise à jour projet':
      this.messageContent = "Je voudrais partager une mise à jour importante sur mon projet.";
      break;

    default:
      this.messageContent = "";
      break;
  }
}
////////////////////////////////// activité du jour //////////////////////////////////////

getActivitesDuJour(): any[] {
  const activites: any[] = [];

  if (!this.currentJournee) return activites;

  // Pointage arrivée
  activites.push({
    label: 'Pointage arrivée',
    heure: this.formatHeure(this.currentJournee.dateDebut),
    type: 'arrivee',
    retard: this.currentJournee.Retard
  });

  // Pauses (Terminé ou Approuvé uniquement)
  const pauses = this.currentJournee.pauses ?? [];
  pauses
    .filter((p: any) => p.statut === 'Terminé' || p.statut === 'Approuvé')
    .forEach((p: any) => {
      const duree = this.calculerDureeMinutes(p.DateDebut, p.dateFin);
      activites.push({
        label: `${p.raison} (${duree} min)`,
        heure: this.formatHeure(p.DateDebut),
        type: 'pause'
      });
    });

  // Pointage sortie
  if (this.currentJournee.dateFin) {
    activites.push({
      label: 'Pointage sortie',
      heure: this.formatHeure(this.currentJournee.dateFin),
      type: 'sortie'
    });
  }

  // Trier par heure
  activites.sort((a, b) => a.heure.localeCompare(b.heure));

  return activites;
}

calculerDureeMinutes(debut: string, fin: string): number {
  if (!debut || !fin) return 0;
  return Math.floor((new Date(fin).getTime() - new Date(debut).getTime()) / 1000 / 60);
}

formatHeure(dateStr: string): string {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

///////////////////////////// projets affectés ///////////////////////////////////////////


loadProjetsAfectes() {
  if (!this.employe?.id) return;

  this.AffectationService.getAffectationsByEmp(this.employe.id).subscribe({
    next: (res: any) => {
      this.projetsAfectes = res.data.map((a: any) => a.projet).filter(Boolean);
      console.log('✅ Projets affectés :', this.projetsAfectes);
      // Charger les rapports pour chaque projet
      this.projetsAfectes.forEach(p => this.loadRapportsByProjet(p.id));
    },
    error: (err) => console.error('❌ Erreur projets affectés:', err)
  });
}

loadRapportsByProjet(projetId: number | string) {
  this.rapportService.getLignesByProjet(projetId, this.employe.id).subscribe({
    next: (res: any) => {
      this.rapportsParProjet[projetId] = res.data;
    },
    error: (err) => console.error('❌ Erreur rapports projet:', err)
  });
}

getTotalRapports(projetId: number | string): number {
  return this.rapportsParProjet[projetId]?.length ?? 0;
}

getRapportsCetteSemaine(projetId: number | string): number {
  const lignes = this.rapportsParProjet[projetId] ?? [];
  const lundi = this.getLundi();
  return lignes.filter((l: any) => new Date(l.createdAt) >= lundi).length;
}

getDernierRapport(projetId: number | string): any {
  const lignes = this.rapportsParProjet[projetId] ?? [];
  if (!lignes.length) return null;
  return [...lignes].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )[0];
}

getDernierRapportHeures(projetId: number | string): string {
  const dernier = this.getDernierRapport(projetId);
  if (!dernier?.heuresTravaille) return '--';
  const h = Math.floor(dernier.heuresTravaille);
  const m = Math.round((dernier.heuresTravaille - h) * 60);
  return m > 0 ? `${h}h ${m}min` : `${h}h 00min`;
}

getDernierRapportDate(projetId: number | string): string {
  const dernier = this.getDernierRapport(projetId);
  if (!dernier) return '--';
  const d = new Date(dernier.createdAt);
  const mois = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
  return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
}

formatDeadline(dateStr: string): string {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  const mois = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
  return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
}

isDepasse(dateStr: string): boolean {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date();
}

getLundi(): Date {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

getProjetIcon(titre: string): string {
  return 'bi-folder';
}

///////////////////////////// pointage entrée ////////////////////////////////////////////

pointerArrivee() {
  const now = new Date();
  const isLate = now.getHours() >= 8 && now.getMinutes() > 15;

  console.log('🟢 Pointage arrivée...');
  console.log('   → Heure :', now.toLocaleTimeString());
  console.log('   → Retard :', isLate ? 'OUI' : 'NON');
  console.log('   → Employé ID :', this.employe?.id);

  const pointageData = {
    dateDebut: now.toISOString(),
    Retard: isLate,
    employe: this.employe?.id
  };

  const soldePausePayload = {
      pauseRapide: 2,
      PauseDejeuner: 1,
      Autre: ''
    };

  this.JourneeService.createJournee(pointageData).pipe(
    switchMap((res: any) => {
      this.currentJournee = res.data;
      console.log('✅ Journée créée dans Strapi :', this.currentJournee);
      console.log('   → ID journée :', this.currentJournee?.id);
      this.startWorkTimer(now);
      console.log('▶️ Timer de travail démarré');
      console.log('🔄 Mise à jour statut employé → Actif...');
      return this.employeService.updateEmploye(this.employe.documentId, {
        nomComplet: this.employe.nomComplet,
        phone: this.employe.phone,
        poste: this.employe.poste,
        departement: this.employe.departement,
        localisation: this.employe.localisation,
        statut: 'Actif'
      });
    }),
    switchMap(() => {
          const journeeId = this.currentJournee?.id;

            if (!journeeId) {
              console.warn('⚠️ ID journée manquant, solde pause ignoré');
              return of(null);
            }

            console.log('🔄 Création solde pause pour journée ID:', journeeId);
            return this.JourneeService.createSoldePauseInitial(journeeId, soldePausePayload);
          })
  ).subscribe({
    next: () => {
      console.log('✅ Statut employé mis à jour → Actif');
      console.log('🎉 Arrivée complètement enregistrée');
      this.arriveToast = true;
      setTimeout(() => this.arriveToast = false, 2000);
    },
    error: (err) => console.error('❌ Erreur pointage arrivée:', err)
  });
}


///////////////////////// dialogue rapport //////////////////////////////////////////////

pointerSortie() {
  if (!this.currentJournee) {
    console.warn('⚠️ pointerSortie : aucune journée active');
    return;
  }
  console.log('🔴 Ouverture dialogue rapport avant sortie...');
  this.openRapportDialog();
}

openRapportDialog() {
  this.projetsRapport = [{ projetId: '', description: '', heures: 0 }];
  this.displayRapportModal = true;

  // Charger uniquement les projets de l'employé
  this.AffectationService.getAffectationsByEmp(this.employe.id).subscribe({
    next: (res: any) => {

       this.projetsDisponibles = res.data.map((affectation: any) => affectation.projet);
      console.log('Projets affectés :', this.projetsDisponibles);
    },
    error: (err) => console.error('Erreur projets affectés:', err)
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

addProjet() {
  this.projetsRapport.push({ projetId: '', description: '', heures: 0 });
}

removeProjet(index: number) {
  this.projetsRapport.splice(index, 1);
}

getTotalHeures(): number {
  return this.projetsRapport.reduce((total, p) => total + (p.heures || 0), 0);
}
submitRapportEtSortie() {
  console.log('📋 Soumission rapport + sortie...');
  console.log('   → Projets :', this.projetsRapport);

  const invalid = this.projetsRapport.some(p => !p.projetId || !p.description || !p.heures);
  if (invalid) {
    console.warn('⚠️ Validation échouée — champs manquants');
    alert('Veuillez remplir tous les champs pour chaque projet.');
    return;
  }

  if (!this.currentJournee) {
    console.warn('⚠️ Aucune journée active');
    return;
  }

  const journeeId = this.currentJournee.documentId || this.currentJournee.id;
  console.log('   → Journée ID :', journeeId);

  this.rapportService.createRapport({
    journee: journeeId,
    DateRapport: new Date().toISOString()
  }).pipe(

    switchMap((rapportRes: any) => {
      const rapportId = rapportRes.data.id;
      console.log('✅ Rapport créé, ID :', rapportId);
      console.log('📝 Création des lignes rapport...');

      const lignes$ = this.projetsRapport.map((p, i) => {
        const payload = {
          description: p.description,
          heuresTravaille: p.heures,
          projet: p.projetId,
          rapport: rapportId
        };
        console.log(`   → Ligne ${i + 1} :`, payload);
        return this.rapportService.createLigneRapport(payload);
      });

      return forkJoin(lignes$);
    }),

    switchMap((lignesRes) => {
      console.log('✅ Lignes rapport créées :', lignesRes.length, 'ligne(s)');
      console.log('🔴 Enregistrement de la sortie...');
      return this.JourneeService.updateJournee(journeeId, {
        dateFin: new Date().toISOString()
      });
    }),

    switchMap(() => {
      console.log('✅ Sortie enregistrée dans Strapi');
      console.log('🔄 Mise à jour statut employé → Inactif...');
      return this.employeService.updateEmploye(this.employe.documentId, {
        nomComplet: this.employe.nomComplet,
        phone: this.employe.phone,
        poste: this.employe.poste,
        departement: this.employe.departement,
        localisation: this.employe.localisation,
        statut: 'Inactif'
      });
    })

  ).subscribe({
    next: () => {
      console.log('✅ Statut employé mis à jour → Inactif');
      console.log('🎉 Processus complet : Rapport + Sortie enregistrés');
      clearInterval(this.workInterval);
      this.currentJournee = null;
      this.workingTime = '00:00:00';
      this.closeRapportDialog();
      this.checkCurrentPointage(this.employe?.id);
      this.sortirToast = true;
      setTimeout(() => this.sortirToast = false, 2000);
    },
    error: (err) => {
      console.error('❌ Erreur lors de la sortie:', err);
      if (err.error?.error) {
        console.error('   → Détail Strapi:', err.error.error.message);
      }
    }
  });
}


//////////////////////////////// demande pause /////////////////////////////////////////

raisons = [
  { label: 'Toilettes',       emoji: '🚻', type: 'rapide'   },
  { label: 'Pause café',      emoji: '☕', type: 'rapide'   },
  { label: 'Pause déjeuner',  emoji: '🍽️', type: 'dejeuner' },
  { label: 'Pause prière',    emoji: '🤲', type: 'rapide'   },
  { label: 'Pause cigarette', emoji: '🚬', type: 'rapide'   },
  { label: 'Autre raison',    emoji: '✏️', type: 'autre'    }
];

durees = [5, 10, 15, 30, 40, 50];

// ─── Dialog ───────────────────────────────────────────────

openPauseDialog() {
  if (!this.currentJournee) {
    alert('Vous devez pointer votre arrivée avant de demander une pause.');
    return;
  }
  // ✅ Bloquer l'ouverture si pause déjà active
  if (this.pauseEnCours) {
    alert('Une pause est déjà en cours. Terminez-la avant d\'en démarrer une nouvelle.');
    return;
  }
  this.raisonPause= '';
  this.dureePause= 0;
  this.autreRaisonTexte = '';
  this.displayPauseModal = true;
}

closePauseDialog() {
  this.displayPauseModal = false;
  this.raisonPause      = '';
  this.dureePause       = 0;
  this.autreRaisonTexte = '';
}

closePauseDialogOnOverlay(event: any) {
  if (event.target.classList.contains('pause-overlay')) {
    this.closePauseDialog();
  }
}

// ─── Sélection ────────────────────────────────────────────

selectRaison(raison: string) {
  this.raisonPause = raison;
  if (raison !== 'Autre raison') this.autreRaisonTexte = '';
}

selectDuree(duree: number) {
  this.dureePause = duree;
}

// ─── Helpers solde ────────────────────────────────────────

getRaisonType(): string {
  return this.raisons.find(r => r.label === this.raisonPause)?.type || '';
}

getSoldeDisponible(): number {
  if (!this.soldePause) return 0;
  const type = this.getRaisonType();
  if (type === 'rapide')   return this.soldePause.pauseRapide   ?? 0;
  if (type === 'dejeuner') return this.soldePause.PauseDejeuner ?? 0;
  return 0;
}

isSoldeInsuffisant(): boolean {
  const type = this.getRaisonType();
  if (type === 'autre') return false;
  return this.getSoldeDisponible() <= 0;
}

// ─── Envoi demande ────────────────────────────────────────

envoyerDemandePause() {
  const type = this.getRaisonType();
  const raisonFinale = type === 'autre'
    ? this.autreRaisonTexte.trim()
    : this.raisonPause;

  // ✅ Validation raison + durée
  if (!raisonFinale || !this.dureePause) {
    alert('Veuillez choisir une raison et une durée.');
    return;
  }

  // ✅ Validation solde insuffisant
  if (type !== 'autre' && this.isSoldeInsuffisant()) {
    alert('Solde de pauses insuffisant.');
    return;
  }

  // ✅ Blocage double pause (sécurité supplémentaire)
  if (this.pauseEnCours) {
    alert('Une pause est déjà en cours. Terminez-la avant d\'en démarrer une nouvelle.');
    return;
  }

  const now = new Date();
  const dateFin = new Date(now.getTime() + this.dureePause * 60 * 1000);
  const needsApproval = type === 'autre';

  const pausePayload = {
    DateDebut : now.toISOString(),
    dateFin   : dateFin.toISOString(),
    raison    : raisonFinale,
    statut    : needsApproval ? 'En attente' : 'Approuvé',
    retard    : false,
    journee   : this.currentJournee.id  // ✅ format relation Strapi v5
  };

  this.PauseService.createPause(pausePayload).subscribe({
    next: (res: any) => {
      console.log('✅ Pause créée :', res);
      this.pauseEnCours = res.data; 

      if (needsApproval) {
        this.SocketService.emitNotification('nouvelle_demande_pause', {
          employeNom: this.employe.nomComplet,
          employeId: this.employe.id,
          typePause: raisonFinale,
          duree: this.dureePause,
          heure: now.toLocaleTimeString()
        });
        alert('Demande envoyée. En attente d\'approbation de l\'admin.');
      } else {
        // ✅ Décrémenter le solde + démarrer le timer
        this.decrementerSolde(type);
        this.startPauseTimer(dateFin);
      }

      this.closePauseDialog();
    },
    error: (err) => console.error('❌ Erreur création pause :', err)
  });
}

// ─── Solde ────────────────────────────────────────────────

decrementerSolde(type: string) {
  if (!this.soldePause) return;

  const soldeId = this.soldePause.documentId || this.soldePause.id;
  let payload: any = {};

  if (type === 'rapide') {
    payload = { pauseRapide: (this.soldePause.pauseRapide ?? 1) - 1 };
  } else if (type === 'dejeuner') {
    payload = { PauseDejeuner: (this.soldePause.PauseDejeuner ?? 1) - 1 };
  }

  this.PauseService.updateSolde(soldeId, payload).subscribe({
    next: () => {
      // ✅ Mutation locale APRÈS confirmation serveur uniquement
      if (type === 'rapide')   this.soldePause.pauseRapide--;
      else if (type === 'dejeuner') this.soldePause.PauseDejeuner--;
      console.log('✅ Solde mis à jour :', payload);
    },
    error: (err) => console.error('❌ Erreur mise à jour solde :', err)
  });
}

// ─── Timer pause ──────────────────────────────────────────

startPauseTimer(dateFin: Date) {
  // ✅ Nettoyer un éventuel ancien timer
  if (this.pauseInterval) clearInterval(this.pauseInterval);

  this.pauseInterval = setInterval(() => {
    const now  = new Date();
    const diff = dateFin.getTime() - now.getTime();

    if (diff <= 0) {
      // ✅ Pause expirée
      clearInterval(this.pauseInterval);
      this.pauseInterval = null;
      this.pauseRestant  = '00:00';
      alert('⏰ Temps de pause écoulé ! Revenez à votre poste.');
      return;
    }

    const minutes  = Math.floor(diff / 60000);
    const secondes = Math.floor((diff % 60000) / 1000);
    this.pauseRestant = `${String(minutes).padStart(2, '0')}:${String(secondes).padStart(2, '0')}`;
  }, 1000);
}

// ─── Terminer pause ───────────────────────────────────────

terminerPause() {
  if (!this.pauseEnCours) return;

  const id = this.pauseEnCours.documentId || this.pauseEnCours.id;
  const now = new Date();
  const datefinPrevue = new Date(this.pauseEnCours.dateFin);
  const retard = now > datefinPrevue; 

  this.PauseService.updatePause(id, {dateFin : now.toISOString(),statut  : 'Terminé',retard  : retard  
  }).subscribe({
    next: () => {
      console.log('✅ Pause terminée' + (retard ? ' ⚠️ avec retard' : ''));
      this.pauseEnCours = null;
      // ✅ Nettoyer le timer et réinitialiser l'affichage
      if (this.pauseInterval) {
        clearInterval(this.pauseInterval);
        this.pauseInterval = null;
      }
      this.pauseRestant = '00:00';
    },
    error: (err) => console.error('❌ Erreur terminer pause :', err)
  });
}

// ─── Nettoyage composant ──────────────────────────────────



}
