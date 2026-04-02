import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { EmployeService } from '../../Services/employe';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { FormsModule } from '@angular/forms';
import { MessageService } from '../../Services2/message';
import { Chatbot } from '../../chatbot/chatbot';
import { Journee } from '../../Services2/journee';
import { Affectation } from '../../Services/affectation';
import { forkJoin, of, switchMap } from 'rxjs';
import { Rapport } from '../../Services2/rapport';
import { Pause } from '../../Services2/pause';
import { SocketService } from '../../Services2/socket-service';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { NotifDrawer } from '../../notif-drawer/notif-drawer';
import { HostListener } from '@angular/core';


registerLocaleData(localeFr, 'fr-FR');

@Component({
  selector: 'app-dashbord',
  imports: [CommonModule, RouterModule, FormsModule, Chatbot,CustomNotification,NotifDrawer],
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
  pauseInterval: any;
  employe: any;
  user: any;

  heuresSemaine: string = '0h';
  tauxPonctualite: number = -1;
  rapportsSemaine: number = 0;
  projetsActifs: number = 0;

  description: any;
  heures: any;

  today: Date = new Date();

  displayContactModal = false;
  sujet = '';
  priority = 'Moyenne';
  messageContent = '';

  arriveToast: boolean = false;
  sortirToast: boolean = false;
  pauseDemandeToast: boolean = false;

  // ✅ AJOUT : toast pour retard de pause
  pauseEnRetard: boolean = false;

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
  pauseEnCoursLoading: boolean = false;
  pauseRestant: any;

  showLogoutToast = false;
  logoutBlocked = false;
  logoutMessage = '';

  agentInstalle: boolean = false;
  agentConnecte: boolean = false;
  // Indique que l'agent est en mode surveillance active pour la session courante.
  agentSessionActif: boolean = false;
  agentTelechargementDemande: boolean = false;
  agentStatutMessage: string = 'Installez et lancez l\'agent pour autoriser le pointage.';

  agentVerificationEnCours : boolean = false;
  agentDernierPing         : Date | null = null;
  agentPollingInterval     : any;

  drawerOpen  : boolean = false;
  unreadCount : number  = 0;

  retardDuree: number = 0;
  retardInterval: any;


  constructor(private ngZone:NgZone,
    private SocketService: SocketService,
    private PauseService: Pause,
    private rapportService: Rapport,
    private AffectationService: Affectation,
    private cdr:ChangeDetectorRef,
    private JourneeService: Journee,
    private messageService: MessageService,
    private employeService: EmployeService,
    private router: Router,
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

  ToConges() { this.router.navigate(['/employe/conges']); }
  toPointages() { this.router.navigate(['/employe/pointage']); }
  toRapports() { this.router.navigate(['/employe/rapport']); }

  // ─── Logout ───────────────────────────────────────────────────────────────

  logout() {
    if (!isPlatformBrowser(this.platformId)) return;

    if (this.pauseEnCours) {
      this.logoutMessage = ' Terminez votre pause avant de vous déconnecter.';
      this.logoutBlocked = true;
      this.showLogoutToast = true;
      setTimeout(() => this.showLogoutToast = false, 3500);
      return;
    }

    if (this.currentJournee && !this.currentJournee.dateFin) {
      this.logoutMessage = ' Pointez votre sortie avant de vous déconnecter.';
      this.logoutBlocked = true;
      this.showLogoutToast = true;
      setTimeout(() => this.showLogoutToast = false, 3500);
      return;
    }

    this.executerLogout();
  }

  executerLogout() {
    if (this.workInterval) clearInterval(this.workInterval);
    if (this.pauseInterval) clearInterval(this.pauseInterval);
    if (this.timeInterval) clearInterval(this.timeInterval);
    if (this.resetTimeout) clearTimeout(this.resetTimeout);

    localStorage.removeItem('user');
    localStorage.removeItem('jwt');
    this.router.navigate(['/login']);
  }

  // ─── ngOnInit ─────────────────────────────────────────────────────────────
@ViewChild('notif') notification!: CustomNotification;

ngOnInit() {
  this.currentJournee = null;
  if (!isPlatformBrowser(this.platformId)) return;

  const userData = localStorage.getItem('user');
  this.user = userData ? JSON.parse(userData) : null;

  const installedLocal    = localStorage.getItem('iowatch_agent_installe') === 'true';
  const downloadRequested = localStorage.getItem('iowatch_agent_download_requested') === 'true';
  this.agentInstalle            = installedLocal || downloadRequested;
  this.agentTelechargementDemande = false;
  this.agentConnecte            = false;
  this.agentSessionActif        = false;

  this.demarrerPollingAgent();

  if (!this.user) { this.router.navigate(['/login']); return; }

  this.timeInterval = setInterval(() => { this.currentTime = new Date(); }, 1000);

  // ── Agent prêt ────────────────────────────────────────────────────────────
  this.SocketService.onAgentPret().subscribe(() => {
    this.ngZone.run(() => {
      this.agentInstalle              = true;
      this.agentTelechargementDemande = false;
      localStorage.setItem('iowatch_agent_installe', 'true');
      this.mettreAJourEtatAgent();
      this.cdr.detectChanges();
    });
  });

  // ── Agent connecté ────────────────────────────────────────────────────────
  this.SocketService.onAgentConnecte().subscribe((data: any) => {
    this.ngZone.run(() => {
      if (Number(data.employeId) === Number(this.employe?.id)) {
        this.agentInstalle              = true;
        this.agentConnecte              = true;
        this.agentTelechargementDemande = false;
        this.agentDernierPing           = new Date();
        localStorage.setItem('iowatch_agent_installe', 'true');
        this.mettreAJourEtatAgent();
        this.cdr.detectChanges();
      }
    });
  });

  // ── Statut agent ──────────────────────────────────────────────────────────
  this.SocketService.onAgentStatut().subscribe((data) => {
    this.ngZone.run(() => {
      this.traiterStatutAgent(data);
      this.cdr.detectChanges();
    });
  });

  // ── Chargement employé ────────────────────────────────────────────────────
  this.employeService.getEmployeByEmail(this.user.email).subscribe({
    next: (employe) => {
      this.employe = employe;
      if (this.employe?.id) {
        this.checkCurrentPointage(this.employe.id);
        this.resetJourneeAtMidnight();
        this.loadProjetsAfectes();
        this.calculerMetriques();
        this.verifierAgentEnTempsReel();
      }
    },
    error: (err) => console.error('❌ Erreur chargement employé:', err)
  });

  // ── Pause approuvée ───────────────────────────────────────────────────────
  this.SocketService.listenToNotifications('pause_approuvee').subscribe((data) => {
    if (Number(data.employeId) !== Number(this.employe?.id)) return;
    this.ngZone.run(() => {
      if (this.pauseEnCours) {
        this.pauseEnCours.statut  = 'Approuvé';
        this.pauseEnCours.dateFin = data.dateFin;
      }
      this.startPauseTimer(new Date(data.dateFin));
      // Arrêter le timer de travail
      if (this.workInterval) clearInterval(this.workInterval);

      this.SocketService.emitNotification('pause_debut', {
        employeId: this.employe.id,
        heure    : new Date().toLocaleTimeString()
      });
      this.notification?.show('Pause approuvée', 'Votre pause a été acceptée !');
      this.cdr.detectChanges();
    });
  });

  // ✅ Pause refusée ─────────────────────────────────────────────────────────
  this.SocketService.listenToNotifications('pause_refusee').subscribe((data) => {
    if (Number(data.employeId) !== Number(this.employe?.id)) return;
    this.ngZone.run(() => {
      // Annuler la pause en attente localement
      if (this.pauseEnCours?.statut === 'En attente') {
        this.pauseEnCours = null;
      }
      this.notification?.show(
        'Demande refusée',
        `Votre demande "${data.raison}" a été refusée.`
      );
      // Recharger pour synchroniser
      if (this.employe?.id) this.checkCurrentPointage(this.employe.id);
      this.cdr.detectChanges();
    });
  });

  // ✅ Nouveau message dans le drawer ────────────────────────────────────────
  this.SocketService.listenToNotifications('nouvelle_message').subscribe((data: any) => {
    if (Number(data?.destinataireId) !== Number(this.user?.id)) return;
    this.ngZone.run(() => {

      if (!this.drawerOpen) {
        this.unreadCount = (this.unreadCount ?? 0) + 1;
      }
      this.cdr.detectChanges();
    });
  });
}

  getUserInitials(): string {
  return (this.employe?.nomComplet ?? '')
    .split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
}

  ngOnDestroy() {
    if (this.agentPollingInterval) clearInterval(this.agentPollingInterval);
  if (this.timeInterval)   clearInterval(this.timeInterval);
  if (this.workInterval)   clearInterval(this.workInterval);
  if (this.pauseInterval)  clearInterval(this.pauseInterval);
  if (this.retardInterval) clearInterval(this.retardInterval); 
  if (this.resetTimeout)   clearTimeout(this.resetTimeout);
  }

///////////////////////////// verification de connection agent //////////////////////////////

demarrerPollingAgent() {
  if (this.agentPollingInterval) clearInterval(this.agentPollingInterval);
  this.agentPollingInterval = setInterval(() => {
    if (this.employe?.id && !this.currentJournee?.dateFin) {
      this.verifierAgentEnTempsReel();
    }
  }, 10_000);
}

verifierAgentEnTempsReel() {
  if (!this.employe?.id || this.agentVerificationEnCours) return;
  this.agentVerificationEnCours = true;

  this.SocketService.pingAgent(this.employe.id).subscribe({
    next: (status: any) => {
      this.ngZone.run(() => {
        // "installe" ne doit PAS piloter la présence locale : on veut garder
        // l'info "installé" même si l'agent est fermé.
        if (status?.installe === true) {
          this.agentInstalle = true;
          localStorage.setItem('iowatch_agent_installe', 'true');
        }

        this.agentConnecte = status?.connecte === true;

        if (this.agentConnecte) this.agentDernierPing = new Date();
        else this.agentDernierPing = null;

        const actifEmploye = status?.actifEmploye === true;
        const statusJourneeId = status?.journeeId ?? null;
        const currentJourneeId =
          this.currentJournee?.id ?? this.currentJournee?.documentId ?? null;

        if (currentJourneeId != null && statusJourneeId != null) {
          this.agentSessionActif =
            actifEmploye && Number(statusJourneeId) === Number(currentJourneeId);
        } else {
          this.agentSessionActif = actifEmploye;
        }

        // Dès que l'agent est détecté, on retire l'état "installation en cours".
        this.agentTelechargementDemande = false;
        this.agentVerificationEnCours = false;
        this.mettreAJourEtatAgent();
        this.cdr.detectChanges();
      });
    },
    error: () => {
      this.agentVerificationEnCours = false;
      this.agentConnecte = false;
      this.agentSessionActif = false;
      this.agentDernierPing = null;
      this.mettreAJourEtatAgent();
    }
  });
}

  resetJourneeAtMidnight() {
    const now = new Date();
    const nextReset = new Date();
    nextReset.setHours(7, 0, 0, 0);
    if (now >= nextReset) nextReset.setDate(nextReset.getDate() + 1);

    const ms = nextReset.getTime() - now.getTime();

    this.resetTimeout = setTimeout(() => {
      if (this.currentJournee && !this.currentJournee.dateFin) {
        const journeeId = this.currentJournee.documentId || this.currentJournee.id;
        const dateFin18h = new Date(this.currentJournee.dateDebut);
        dateFin18h.setHours(18, 0, 0, 0);

        this.JourneeService.updateJournee(journeeId, {
          dateFin: dateFin18h.toISOString()
        }).subscribe({
          next: () => console.log('✅ Journée clôturée automatiquement à 18h00'),
          error: (err) => console.error('❌ Erreur clôture automatique:', err)
        });
      }

      this.currentJournee = null;
      this.pauseEnCours = null;
      this.soldePause = null;
      this.agentSessionActif = false;
      this.workingTime = '00:00:00';
      this.pauseRestant = '00:00';
      this.pauseEnRetard = false;
      clearInterval(this.workInterval);
      if (this.pauseInterval) clearInterval(this.pauseInterval);

      this.resetJourneeAtMidnight();
    }, ms);
  }

  checkCurrentPointage(employeId: any) {
    if (!employeId) return;

    const today = new Date().toISOString().split('T')[0];

    this.JourneeService.getTodayPointage(employeId, today).subscribe({
      next: (res) => {
        this.currentJournee = res;
        this.soldePause = this.currentJournee?.soldes_pause;

        if (this.currentJournee) {
          const debutJour = new Date(this.currentJournee.dateDebut)
            .toISOString().split('T')[0];

          if (debutJour < today && !this.currentJournee.dateFin) {
            const journeeId = this.currentJournee.documentId || this.currentJournee.id;
            const dateFin18h = new Date(this.currentJournee.dateDebut);
            dateFin18h.setHours(18, 0, 0, 0);

            console.warn('⚠️ Journée précédente non clôturée — correction automatique');

            // ✅ Clôturer la journée à 18h ET mettre le statut employé à Inactif
            this.JourneeService.updateJournee(journeeId, {
              dateFin: dateFin18h.toISOString()
            }).pipe(
              switchMap(() =>
                this.employeService.updateEmploye(this.employe.documentId, {
                  nomComplet   : this.employe.nomComplet,
                  phone        : this.employe.phone,
                  poste        : this.employe.poste,
                  departement  : this.employe.departement,
                  localisation : this.employe.localisation,
                  statut       : 'Inactif'
                })
              )
            ).subscribe({
              next: () => {
                console.log('✅ Journée précédente clôturée à 18h00 — statut → Inactif');
                this.employe.statut  = 'Inactif';
                this.currentJournee  = null;
                this.soldePause      = null;
                this.agentSessionActif = false;
              },
              error: (err) => console.error('❌ Erreur correction journée:', err)
            });
            return;
          }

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
  this.pauseEnCoursLoading = true;

  this.PauseService.getPausesByJournee(this.currentJournee.id).subscribe({
    next: (res: any) => {
      const pauses = res?.data ?? [];
      const pausePending  = pauses.find((p: any) => p.statut === 'En attente') ?? null;
      const pauseApproved = pauses.find((p: any) =>
        p.statut === 'Approuvé' && new Date(p.dateFin) > new Date()
      ) ?? null;

      // ✅ Priorité : pause approuvée d'abord, sinon pause en attente
      this.pauseEnCours = pauseApproved ?? pausePending;

      if (this.pauseEnCours?.statut === 'Approuvé') {
        // ✅ Stopper le timer de travail UNIQUEMENT si approuvée
        this.startPauseTimer(new Date(this.pauseEnCours.dateFin));
        if (this.workInterval) clearInterval(this.workInterval);
      } else {
        // "En attente" ou aucune pause → timer de travail continue
        if (this.pauseInterval) clearInterval(this.pauseInterval);
        this.pauseInterval = null;
      }

      this.pauseEnCoursLoading = false;
    },
    error: (err) => {
      this.pauseEnCoursLoading = false;
      console.error('❌ Erreur pause en cours:', err);
    }
  });
}

  // ───────────────────────────── Timer travail ────────────────────────────────────────────────────────

  startWorkTimer(startTime: Date) {
  if (this.workInterval) clearInterval(this.workInterval);

  this.workInterval = setInterval(() => {
    if (this.pauseEnCours?.statut === 'Approuvé') return;

    const now  = new Date().getTime();
    const diff = Math.floor((now - startTime.getTime()) / 1000);
    const h = Math.floor(diff / 3600).toString().padStart(2, '0');
    const m = Math.floor((diff % 3600) / 60).toString().padStart(2, '0');
    const s = Math.floor(diff % 60).toString().padStart(2, '0');
    this.workingTime = `${h}:${m}:${s}`;
  }, 1000);
}

  // ───────────────────────────── Timer pause CORRIGÉ ──────────────────────────────────────────────────

startPauseTimer(dateFin: Date) {
  if (this.pauseInterval) clearInterval(this.pauseInterval);

  this.pauseInterval = setInterval(() => {
    const now  = new Date();
    const diff = dateFin.getTime() - now.getTime();

    if (diff <= 0) {
      clearInterval(this.pauseInterval);
      this.pauseInterval = null;
      this.pauseRestant  = '00:00';
      this.pauseEnRetard = true;

      // ✅ Démarrer le compteur de retard
      this.retardDuree = 0;
      if (this.retardInterval) clearInterval(this.retardInterval);
      this.retardInterval = setInterval(() => {
        this.retardDuree++;
        this.cdr.detectChanges();
      }, 1000);

      return;
    }

    const minutes  = Math.floor(diff / 60000);
    const secondes = Math.floor((diff % 60000) / 1000);
    this.pauseRestant = `${String(minutes).padStart(2,'0')}:${String(secondes).padStart(2,'0')}`;
  }, 1000);
}


formatRetard(): string {
  const m = Math.floor(this.retardDuree / 60);
  const s = this.retardDuree % 60;
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

  // ───────────────────────────── Contact admin ────────────────────────────────────────────────────────

  showContactDialog() { this.displayContactModal = true; }

  closeContactDialog() {
    this.displayContactModal = false;
    this.sujet = '';
    this.messageContent = '';
  }

  closeContactDialogOnOverlay(event: any) {
    if (event.target.classList.contains('modal-overlay')) this.closeContactDialog();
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

          this.messageService.createMessage(messagePayload).subscribe({
            next: (res) => {
              const createdMessageId = res.data.id;
              const destinatairePayload = {
                estLu: false,
                message: createdMessageId,
                destinataire: admin.id
              };
              this.messageService.createDestinataireMessage(destinatairePayload).subscribe({
                next: () => {
                  this.SocketService.emitNotification('nouvelle_message', {
                    employeNom: this.employe?.nomComplet,
                    messageId: createdMessageId,
                    sujet: this.sujet
                  });
                  this.closeContactDialog();
                  this.resetForm();
                },
                error: (err) => console.error('Erreur lien destinataire', err)
              });
            },
            error: (err) => console.error('Erreur création message', err)
          });
        }
      },
      error: (err) => console.error('Erreur récupération Admin', err)
    });
  }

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
        this.messageContent = '';
        break;
    }
  }

  // ───────────────────────────── Activités du jour ────────────────────────────────────────────────────

  getActivitesDuJour(): any[] {
    const activites: any[] = [];
    if (!this.currentJournee) return activites;

    activites.push({
      label: 'Pointage arrivée',
      heure: this.formatHeure(this.currentJournee.dateDebut),
      type: 'arrivee',
      retard: this.currentJournee.Retard
    });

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

    if (this.currentJournee.dateFin) {
      activites.push({
        label: 'Pointage sortie',
        heure: this.formatHeure(this.currentJournee.dateFin),
        type: 'sortie'
      });
    }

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


// ───────────────────────────── calculerMetriques() ──────────────────────────────────────────────────
calculerMetriques() {
  if (!this.employe?.id) return;

  const lundi = this.getLundi();
  const finSem = new Date();

  this.JourneeService.getJourneesByEmployeAndPeriode(
    this.employe.id,
    lundi.toISOString(),
    finSem.toISOString()
  ).subscribe({
    next: (res: any) => {
      const journees = res.data ?? [];

      // Heures travaillées
      const totalMin = journees.reduce((acc: number, j: any) => {
        if (!j.dateDebut || !j.dateFin) return acc;
        return acc + Math.floor(
          (new Date(j.dateFin).getTime() - new Date(j.dateDebut).getTime()) / 60000
        );
      }, 0);
      const h = Math.floor(totalMin / 60);
      const m = totalMin % 60;
      this.heuresSemaine = m > 0 ? `${h}h${m}` : `${h}h`;

      const total = journees.length;

      // ✅ -1 si aucune journée cette semaine
      if (total === 0) {
        this.tauxPonctualite = -1;
      } else {
        const sansRetard = journees.filter((j: any) => !j.Retard && !j.retard).length;
        this.tauxPonctualite = Math.round((sansRetard / total) * 100);
      }

      // Rapports
      this.rapportsSemaine = journees.filter(
        (j: any) => j.rapport !== null && j.rapport !== undefined
      ).length;
    },
    error: (err) => console.error('❌ Erreur journées semaine:', err)
  });

  this.AffectationService.getAffectationsByEmp(this.employe.id).subscribe({
    next: (res: any) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      this.projetsActifs = res.data
        .map((a: any) => a.projet)
        .filter((p: any) => {
          if (!p) return false;
          if (!p.datelimite) return true;
          return new Date(p.datelimite) >= today;
        }).length;
    },
    error: (err) => console.error('❌ Erreur projets actifs:', err)
  });
}

// ───────────────────────────── installer agent () ───────────────────────────────────────────────────────

installerAgent() {
  const url  = 'http://localhost:1337/uploads/IO_Watch_Agent_Setup_bb0c19f8b7.exe';
  const link = document.createElement('a');
  link.href     = url;
  link.download = 'IOWatch-Agent-Setup.exe';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  this.agentTelechargementDemande = true;
  localStorage.setItem('iowatch_agent_download_requested', 'true');
  localStorage.setItem('iowatch_agent_installe', 'true');
  this.mettreAJourEtatAgent();
}

  private traiterStatutAgent(data: any) {
    const employeId = Number(data?.employeId ?? data?.employeeId ?? data?.employe?.id);
    if (this.employe?.id && employeId && employeId !== this.employe.id) return;

    const actif = data?.actif === true || data?.actif === 'true';
    const journeeId = data?.journeeId ?? null;

    // Cet event n'est envoyé que par un agent Python connecté et piloté.
    this.agentInstalle = true;
    this.agentConnecte = true;
    this.agentTelechargementDemande = false;

    // Met à jour l'état de surveillance uniquement pour la session courante.
    if (this.currentJournee && !this.currentJournee.dateFin) {
      const currentId = this.currentJournee.documentId ?? this.currentJournee.id ?? null;
      if (journeeId != null && currentId != null) {
        this.agentSessionActif = actif && Number(journeeId) === Number(currentId);
      } else {
        // fallback si le backend ne renvoie pas journeeId
        this.agentSessionActif = actif;
      }
    } else {
      this.agentSessionActif = false;
    }

    this.mettreAJourEtatAgent();
  }

  private mettreAJourEtatAgent() {
    if (this.agentInstalle && this.agentConnecte) {
      this.agentStatutMessage = 'Agent détecté et connecté. Vous pouvez pointer votre arrivée.';
      return;
    }

    if (this.agentInstalle && !this.agentConnecte) {
      this.agentStatutMessage = 'Agent installé mais non connecté à l\'application.';
      return;
    }

    if (this.agentTelechargementDemande) {
      this.agentStatutMessage = 'Téléchargement lancé. Terminez l\'installation puis connectez l\'agent.';
      return;
    }

    this.agentStatutMessage = 'Installez et lancez l\'agent pour autoriser le pointage.';
  }

  // Permet de passer à "Agent installé — connexion requise" si l'agent est déjà installé
  // sur le PC, mais n'est pas actuellement en ligne (ou si l'état local a été perdu).
  marquerAgentInstalleLocalement() {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem('iowatch_agent_installe', 'true');
    this.agentInstalle = true;
    this.agentTelechargementDemande = false;
    this.agentConnecte = false;
    this.agentSessionActif = false;
    this.mettreAJourEtatAgent();
    this.cdr.detectChanges();
  }


  getPointageArriveeTitle(): string {
    if (this.isWeekend()) return 'Désactivé le weekend';
    if (this.isEnConge()) return 'Vous êtes en congé';
    if (!this.agentInstalle) return 'L\'agent doit être installé avant le pointage';
    if (!this.agentConnecte) return 'L\'agent doit être connecté à l\'application avant le pointage';
    if(this.projetsAfectes.length === 0) return 'Aucun projet actif - contactez votre administrateur';
    return 'Pointer votre arrivée';
  }

// ───────────────────────────── getTauxClass() ───────────────────────────────────────────────────────
getTauxClass(): string {
  if (this.tauxPonctualite === -1) return 'taux-neutral';
  if (this.tauxPonctualite >= 80)  return 'taux-green';
  if (this.tauxPonctualite >= 50)  return 'taux-yellow';
  return 'taux-red';
}

  // ───────────────────────────── Projets affectés ─────────────────────────────────────────────────────

  loadProjetsAfectes() {
    if (!this.employe?.id) return;

    this.AffectationService.getAffectationsByEmp(this.employe.id).subscribe({
      next: (res: any) => {
        this.projetsAfectes = res.data.map((a: any) => a.projet).filter(Boolean);
        this.projetsAfectes.forEach(p => this.loadRapportsByProjet(p.id));
      },
      error: (err) => console.error('❌ Erreur projets affectés:', err)
    });
  }

  loadRapportsByProjet(projetId: number | string) {
    this.rapportService.getLignesByProjet(projetId, this.employe.id).subscribe({
      next: (res: any) => { this.rapportsParProjet[projetId] = res.data; },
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

  isDepasse(dateStr: string): boolean {
    if (!dateStr) return false;
    const limite = new Date(dateStr);
    limite.setHours(23, 59, 59, 999);
    return limite < new Date();
  }

  getProjetsActifs(): any[] {
    return this.projetsAfectes.filter(p => !this.isDepasse(p.datelimite));
  }

  getProjetsDepasses(): any[] {
    return this.projetsAfectes.filter(p => this.isDepasse(p.datelimite));
  }

  formatDeadline(dateStr: string): string {
    if (!dateStr) return 'Aucune échéance';
    const d = new Date(dateStr);
    const mois = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun',
      'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
    return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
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
    return this.formatDeadline(dernier.createdAt);
  }

  getLundi(): Date {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  getProjetIcon(): string {
    return 'bi-folder';
  }

  // ───────────────────────────── Pointage arrivée ─────────────────────────────────────────────────────

  isWeekend(): boolean {
    const jour = new Date().getDay();
    return jour === 0 || jour === 6;
  }

isEnConge(): boolean {
  const conges = this.employe?.conges ?? [];
  if (!conges.length) return false;

  const now   = new Date();
  // ✅ Comparaison sur la date locale uniquement (YYYY-MM-DD)
  const todayStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;

  return conges.some((conge: any) => {
    const debutStr = conge.dateDebut?.split('T')[0]; 
    const finStr   = conge.dateFin?.split('T')[0]; 

    const match = conge.statut?.trim() === 'Approuvé'
               && todayStr >= debutStr
               && todayStr <= finStr;

    console.log(`📋 ${conge.statut} | ${debutStr} → ${finStr} | today: ${todayStr} | match: ${match}`);
    return match;
  });
}


 private getBlocagePointageArrivee(): string | null {
  if (this.currentJournee && !this.currentJournee.dateFin) return 'Une session est deja en cours';
  if (this.agentVerificationEnCours) return 'Verification de l agent en cours';
  if (this.isWeekend()) return 'Desactive le weekend';
  if (this.isEnConge()) return 'Vous etes en conge';
  if (!this.employe?.id) return 'Chargement du profil employe en cours';
  if (!this.agentInstalle) return 'L agent doit etre installe avant le pointage';
  if (!this.agentConnecte) return 'L agent doit etre connecte a l application avant le pointage';
  if (this.projetsAfectes.length === 0) return 'Aucun projet affecté. Contactez votre manager.';
  return null;
}

  peutPointerArrivee(): boolean {
    return this.getBlocagePointageArrivee() === null;
  }


afficherToastPointageBloque() {
  if (!this.agentInstalle) {
    this.logoutMessage = "L'agent doit être installé avant de pointer.";
  } else if (!this.agentConnecte) {
    this.logoutMessage = "L'agent doit être connecté à l'application avant de pointer.";
  } else if (!this.agentSessionActif) {
    this.logoutMessage = "La surveillance n'est pas active pour votre session. Patientez quelques secondes.";
  } else {
    this.logoutMessage = "Action bloquée : vérifiez l'état de surveillance de l'agent.";
  }
  this.logoutBlocked = true;
  this.showLogoutToast = true;
  setTimeout(() => this.showLogoutToast = false, 4000);
}

executerPointageArrivee() {
  const now    = new Date();
  const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 15);

  this.JourneeService.createJournee({
    dateDebut : now.toISOString(),
    Retard    : isLate,
    employe   : this.employe?.id
  }).pipe(
    switchMap((res: any) => {
      this.currentJournee = res.data;
      this.startWorkTimer(now);
      return this.employeService.updateEmploye(this.employe.documentId, {
        nomComplet: this.employe.nomComplet, phone: this.employe.phone,
        poste: this.employe.poste, departement: this.employe.departement,
        localisation: this.employe.localisation, statut: 'Actif'
      });
    }),
    switchMap(() => {
      const journeeId = this.currentJournee?.id;
      return journeeId
        ? this.JourneeService.createSoldePauseInitial(journeeId, { pauseRapide: 2, PauseDejeuner: 1, Autre: '' })
        : of(null);
    })
  ).subscribe({
    next: (res: any) => {
      this.soldePause = res?.data ?? null;
      this.arriveToast = true;
      setTimeout(() => this.arriveToast = false, 2000);
      this.checkCurrentPointage(this.employe.id);
      // Strict : on autorisera pause/sortie uniquement quand l'agent aura confirmé la surveillance active.
      this.agentSessionActif = false;
      this.SocketService.demarrerAgent(this.employe.id, this.currentJournee.id);
      if (this.agentPollingInterval) clearInterval(this.agentPollingInterval);
    },
    error: (err) => console.error('❌ Erreur pointage arrivée:', err)
  });
}


pointerArrivee() {
  if (this.isWeekend() || this.isEnConge()) return;

  if (this.projetsAfectes.length === 0) {
    this.logoutMessage = "Aucun projet affecté. Contactez votre administrateur.";
    this.showLogoutToast = true;
    setTimeout(() => { this.showLogoutToast = false; }, 4000);
    return;
  }

  if (!this.agentInstalle || !this.agentConnecte) {
    this.afficherToastPointageBloque();
    return;
  }

  this.agentVerificationEnCours = true;
  this.SocketService.pingAgent(this.employe.id).subscribe({
    next: (status: any) => {
      this.ngZone.run(() => {
        this.agentVerificationEnCours = false;
        this.agentConnecte = status?.connecte === true;
        this.mettreAJourEtatAgent();
        if (!this.agentConnecte) {
          this.afficherToastPointageBloque();
          this.cdr.detectChanges();
          return;
        }
        this.executerPointageArrivee();
      });
    },
    error: () => {
      this.agentVerificationEnCours = false;
      this.agentConnecte = false;
      this.agentSessionActif = false;
      this.afficherToastPointageBloque();
    }
  });
}

  // ─────────────────────────────────────── Rapport & sortie ─────────────────────────────────────────────────────


@HostListener('window:beforeunload', ['$event'])
onBeforeUnload(event: BeforeUnloadEvent): void {
  if (this.currentJournee && !this.currentJournee.dateFin) {
    event.preventDefault();
    event.returnValue = ''; 
  }
}


  pointerSortie() {
    if (!this.currentJournee) return;
    if (this.pauseEnCoursLoading) {
      this.logoutMessage = "Vérification de l'état de pause en cours. Patientez.";
      this.logoutBlocked = true;
      this.showLogoutToast = true;
      setTimeout(() => this.showLogoutToast = false, 4000);
      return;
    }
    if (!this.agentConnecte || !this.agentSessionActif) {
      this.afficherToastPointageBloque();
      return;
    }
    this.openRapportDialog();
  }

  openRapportDialog() {
    this.projetsRapport = [{ projetId: '', description: '', heures: 0 }];
    this.displayRapportModal = true;

    this.AffectationService.getAffectationsByEmp(this.employe.id).subscribe({
      next: (res: any) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        this.projetsDisponibles = res.data
          .map((affectation: any) => affectation.projet)
          .filter((projet: any) => {
            if (!projet?.datelimite) return true;
            return new Date(projet.datelimite) >= today;
          });
      },
      error: (err) => console.error('Erreur projets affectés:', err)
    });
  }

  closeRapportDialog() {
    this.displayRapportModal = false;
    this.projetsRapport = [];
  }

  closeRapportDialogOnOverlay(event: any) {
    if (event.target.classList.contains('rapport-overlay')) this.closeRapportDialog();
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
    const invalid = this.projetsRapport.some(p => !p.projetId || !p.description || !p.heures);
    if (invalid) {
      alert('Veuillez remplir tous les champs pour chaque projet.');
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const projetDepasse = this.projetsRapport.some(p => {
      const projet = this.projetsDisponibles.find((d: any) => d.id == p.projetId);
      if (!projet?.dateLimite) return false;
      return new Date(projet.dateLimite) < today;
    });

    if (projetDepasse) {
      alert('❌ Un ou plusieurs projets sélectionnés ont une deadline dépassée.');
      return;
    }

    if (!this.currentJournee) return;

    const journeeId = this.currentJournee.documentId || this.currentJournee.id;

    this.rapportService.createRapport({
      journee: journeeId,
      DateRapport: new Date().toISOString()
    }).pipe(
      switchMap((rapportRes: any) => {
        const rapportId = rapportRes.data.id;
        const lignes$ = this.projetsRapport.map(p =>
          this.rapportService.createLigneRapport({
            description: p.description,
            heuresTravaille: p.heures,
            projet: p.projetId,
            rapport: rapportId
          })
        );
        return forkJoin(lignes$);
      }),
      switchMap(() =>
        this.JourneeService.updateJournee(journeeId, {
          dateFin: new Date().toISOString()
        })
      ),
      switchMap(() =>
        this.employeService.updateEmploye(this.employe.documentId, {
          nomComplet: this.employe.nomComplet,
          phone: this.employe.phone,
          poste: this.employe.poste,
          departement: this.employe.departement,
          localisation: this.employe.localisation,
          statut: 'Inactif'
        })
      )
    ).subscribe({
     next: () => {
      clearInterval(this.workInterval);

      // ✅ On garde currentJournee avec dateFin pour que le badge "Session terminée" s'affiche
      if (this.currentJournee) {
        this.currentJournee = {
          ...this.currentJournee,
          dateFin: new Date().toISOString()
        };
      }

      this.soldePause = null;
      this.workingTime = '00:00:00';
      this.agentSessionActif = false;
      this.closeRapportDialog();
      this.calculerMetriques();
      this.sortirToast = true;
      setTimeout(() => this.sortirToast = false, 2000);
      // ✅ Arrêter l'agent
      this.SocketService.arreterAgent(this.employe.id);
      const journeeIdForCleanup = this.currentJournee?.id ?? this.currentJournee?.documentId;
      if (journeeIdForCleanup) {
        this.SocketService.nettoyerPausesSortie(this.employe.id, Number(journeeIdForCleanup));
      }

    },
      error: (err) => {
        console.error('❌ Erreur lors de la sortie:', err);
        if (err.error?.error) {
          console.error('   → Détail Strapi:', err.error.error.message);
        }
      }
    });
  }

  // ───--------------------------------- Pause ────────────────────────────────────────────────────────────

  raisons = [
    { label: 'Toilettes', emoji: '🚻', type: 'rapide' },
    { label: 'Pause café', emoji: '☕', type: 'rapide' },
    { label: 'Pause déjeuner', emoji: '🍽️', type: 'dejeuner' },
    { label: 'Pause prière', emoji: '🤲', type: 'rapide' },
    { label: 'Pause cigarette', emoji: '🚬', type: 'rapide' },
    { label: 'Autre raison', emoji: '✏️', type: 'autre' }
  ];

  getDureesDisponibles(): { label: string; minutes: number }[] {
    const type = this.getRaisonType();

    if (type === 'dejeuner') {
      return [
        { label: '30 minutes', minutes: 30 },
        { label: '45 minutes', minutes: 45 },
        { label: '1 heure', minutes: 60 }
      ];
    }

    if (type === 'autre') {
      return [
        { label: '5 minutes', minutes: 5 },
        { label: '10 minutes', minutes: 10 },
        { label: '15 minutes', minutes: 15 },
        { label: '30 minutes', minutes: 30 },
        { label: '45 minutes', minutes: 45 },
        { label: '1 heure', minutes: 60 },
        { label: '1h 30min', minutes: 90 },
        { label: '2 heures', minutes: 120 },
        { label: '3 heures', minutes: 180 }
      ];
    }

    return [
      { label: '5 minutes', minutes: 5 },
      { label: '10 minutes', minutes: 10 },
      { label: '15 minutes', minutes: 15 },
      { label: '30 minutes', minutes: 30 }
    ];
  }

  selectRaison(raison: string) {
    this.raisonPause = raison;
    this.dureePause = 0;
    if (raison !== 'Autre raison') this.autreRaisonTexte = '';
  }

 openPauseDialog() {

  if (!this.currentJournee) {
    this.logoutMessage = 'Vous devez pointer votre arrivée avant de demander une pause.';
    this.showLogoutToast = true;
    setTimeout(() => this.showLogoutToast = false, 3500);
    return;
  }
  if (this.pauseEnCoursLoading) {
    this.logoutMessage = 'Vérification en cours. Patientez quelques secondes.';
    this.showLogoutToast = true;
    setTimeout(() => this.showLogoutToast = false, 3500);
    return;
  }

  if (this.pauseEnCours?.statut === 'Approuvé') {
    this.logoutMessage = 'Une pause est déjà en cours. Terminez-la avant d\'en démarrer une nouvelle.';
    this.showLogoutToast = true;
    setTimeout(() => this.showLogoutToast = false, 3500);
    return;
  }
  if (!this.agentConnecte || !this.agentSessionActif) {
    this.afficherToastPointageBloque();
    return;
  }
  this.raisonPause     = '';
  this.dureePause      = 0;
  this.autreRaisonTexte = '';
  this.displayPauseModal = true;
}

  closePauseDialog() {
    this.displayPauseModal = false;
    this.raisonPause = '';
    this.dureePause = 0;
    this.autreRaisonTexte = '';
  }

  closePauseDialogOnOverlay(event: any) {
    if (event.target.classList.contains('pause-overlay')) this.closePauseDialog();
  }

  selectDuree(duree: number) {
    this.dureePause = duree;
  }

  getRaisonType(): string {
    return this.raisons.find(r => r.label === this.raisonPause)?.type || '';
  }

  getSoldeDisponible(): number {
    if (!this.soldePause) return 0;
    const type = this.getRaisonType();
    if (type === 'rapide') return this.soldePause.pauseRapide ?? 0;
    if (type === 'dejeuner') return this.soldePause.PauseDejeuner ?? 0;
    return 0;
  }

  isSoldeInsuffisant(): boolean {
    const type = this.getRaisonType();
    if (type === 'autre') return false;
    return this.getSoldeDisponible() <= 0;
  }

  envoyerDemandePause() {
    const type = this.getRaisonType();
    const raisonFinale = type === 'autre'
      ? this.autreRaisonTexte.trim()
      : this.raisonPause;

    if (!raisonFinale || !this.dureePause) {
      alert('Veuillez choisir une raison et une durée.');
      return;
    }
    if (!this.agentConnecte || !this.agentSessionActif) {
      this.afficherToastPointageBloque();
      return;
    }
    if (type !== 'autre' && this.isSoldeInsuffisant()) {
      alert('Solde de pauses insuffisant.');
      return;
    }
    
   if (this.pauseEnCours?.statut === 'Approuvé') {
  alert('Une pause est déjà en cours. Terminez-la avant d\'en démarrer une nouvelle.');
  return;
}

    const now = new Date();
    const dateFin = new Date(now.getTime() + this.dureePause * 60 * 1000);
    const needsApproval = type === 'autre';

    const pausePayload = {
      DateDebut: now.toISOString(),
      dateFin: dateFin.toISOString(),
      raison: raisonFinale,
      statut: needsApproval ? 'En attente' : 'Approuvé',
      retard: false,
      journee: this.currentJournee.id
    };

    this.PauseService.createPause(pausePayload).subscribe({
      next: (res: any) => {
        this.pauseEnCours = res.data;
        // ✅ Réinitialiser le flag retard à chaque nouvelle pause
        this.pauseEnRetard = false;

        if (needsApproval) {
          this.SocketService.emitNotification('nouvelle_demande_pause', {
            employeNom: this.employe.nomComplet,
            employeId: this.employe.id,
            typePause: raisonFinale,
            duree: this.dureePause,
            heure: now.toLocaleTimeString()
          });
            this.pauseDemandeToast = true;
            setTimeout(() => this.pauseDemandeToast = false, 3500);
        } else {
          this.employeService.updateEmploye(this.employe.documentId, {
            nomComplet: this.employe.nomComplet,
            phone: this.employe.phone,
            poste: this.employe.poste,
            departement: this.employe.departement,
            localisation: this.employe.localisation,
            statut: 'En pause'
          }).subscribe({
            next: () => { this.employe.statut = 'En pause'; },
            error: (err) => console.error('❌ Erreur statut En pause:', err)
          });

          this.decrementerSolde(type);
          this.startPauseTimer(dateFin);

          // ✅ Recharger la journée pour que la pause s'affiche dans les activités
          this.checkCurrentPointage(this.employe.id);
           
          this.SocketService.emitNotification('pause_rapide_debut', {
              employeId  : this.employe.id,
              employeNom : this.employe.nomComplet,
              raison     : raisonFinale,
              dateFin    : dateFin.toISOString(),
              heure      : now.toLocaleTimeString()
            });

          this.SocketService.emitNotification('pause_debut', {
            employeId: this.employe.id,
            raison   : raisonFinale,
            heure    : now.toLocaleTimeString()
        });

        console.log('☕ Signal pause_debut envoyé');
        }

        this.closePauseDialog();
      },
      error: (err) => console.error('❌ Erreur création pause :', err)
    });
  }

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
        if (type === 'rapide') this.soldePause.pauseRapide--;
        else if (type === 'dejeuner') this.soldePause.PauseDejeuner--;
      },
      error: (err) => console.error('❌ Erreur mise à jour solde :', err)
    });
  }

  // ─── Terminer pause ───────────────────────────────────────────────────────
  
 terminerPause() {
  if (!this.pauseEnCours) return;
  if (!this.agentConnecte) {
    this.logoutMessage = "Impossible de terminer la pause : l'agent n'est pas connecté.";
    this.logoutBlocked = true;
    this.showLogoutToast = true;
    setTimeout(() => this.showLogoutToast = false, 4000);
    return;
  }

  const id = this.pauseEnCours.documentId || this.pauseEnCours.id;
  const now = new Date();
  const datefinPrevue = new Date(this.pauseEnCours.dateFin);
  const retard = now > datefinPrevue;

  // ✅ Calculer la durée de retard en minutes (0 si pas de retard)
  const dureeRetard = retard
    ? Math.floor((now.getTime() - datefinPrevue.getTime()) / 60000)
    : 0;

  this.PauseService.updatePause(id, {
    dateFin    : now.toISOString(),
    statut     : 'Terminé',
    retard     : retard,
    dureeRetard: dureeRetard   // ✅ nouveau
  }).subscribe({
    next: () => {
       this.pauseEnCours  = null;
       this.pauseEnRetard = false;

      
        if (this.retardInterval) {
          clearInterval(this.retardInterval);
          this.retardInterval = null;
        }
        this.retardDuree = 0;
      this.pauseRestant = '00:00';

      this.checkCurrentPointage(this.employe.id);

      this.SocketService.emitNotification('pause_fin', {
        employeId: this.employe.id,
        heure    : new Date().toLocaleTimeString()
      });
      console.log('▶️ Signal pause_fin envoyé');

      if (this.currentJournee) {
        this.startWorkTimer(new Date(this.currentJournee.dateDebut));
      }

      this.employeService.updateEmploye(this.employe.documentId, {
        nomComplet  : this.employe.nomComplet,
        phone       : this.employe.phone,
        poste       : this.employe.poste,
        departement : this.employe.departement,
        localisation: this.employe.localisation,
        statut      : 'Actif'
      }).subscribe({
        next : () => { this.employe.statut = 'Actif'; },
        error: (err) => console.error('❌ Erreur statut Actif:', err)
      });
    },
    error: (err) => console.error('❌ Erreur terminer pause :', err)
  });
}
}
