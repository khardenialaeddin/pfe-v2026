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
import { Settings } from '../../settings';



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
  settings: any;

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
  projetsRapport: { projetId: string; description: string; heures: number; minutesStr: string }[] = [];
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
 
  agentVerificationEnCours : boolean = false;
  agentDernierPing         : Date | null = null;
  agentPollingInterval     : any;

  drawerOpen  : boolean = false;
  unreadCount : number  = 0;

  retardDuree: number = 0;
  retardInterval: any;



  agentLancementEnCours: boolean = false;  
  agentFermetureEnCours: boolean = false;


  constructor(private settingsService: Settings,
    private ngZone:NgZone,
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
    if (!this.user) { this.router.navigate(['/login']); return; }

  // ✅ Restaurer l'état d'installation depuis localStorage
  this.agentInstalle  = localStorage.getItem('iowatch_agent_installe') === 'true';
  this.agentConnecte  = false;
  this.agentSessionActif = false;

  this.timeInterval = setInterval(() => { this.currentTime = new Date(); }, 1000);

   this._pingLauncher();

  this.demarrerPollingAgent();


   this.SocketService.onFermetureBloquee().subscribe((data: any) => {
    if (Number(data?.employeId) !== Number(this.employe?.id)) return;
    this.ngZone.run(() => {
      this.agentFermetureEnCours = false;
      this.logoutMessage = data?.raison ?? 'Fermez d\'abord votre session de travail.';
      this.logoutBlocked = true;
      this.showLogoutToast = true;
      setTimeout(() => this.showLogoutToast = false, 4500);
      this.cdr.detectChanges();
    });
  });


   this.SocketService.onAgentFerme().subscribe((data: any) => {
    if (data?.employeId && Number(data.employeId) !== Number(this.employe?.id)) return;
    this.ngZone.run(() => {
      this.agentConnecte     = false;
      this.agentSessionActif = false;
      this.agentFermetureEnCours = false;
      this.agentDernierPing  = null;
      this.mettreAJourEtatAgent();
      this.cdr.detectChanges();
    });
  });




  // ── Agent prêt ────────────────────────────────────────────────────────────
  this.SocketService.onAgentPret().subscribe(() => {
    this.ngZone.run(() => {
      this.agentInstalle              = true;
      localStorage.setItem('iowatch_agent_installe', 'true');
      this.mettreAJourEtatAgent();
      this.cdr.detectChanges();
    });
  });

  // ── Agent connecté ────────────────────────────────────────────────────────
  this.SocketService.onAgentConnecte().subscribe((data: any) => {
    this.ngZone.run(() => {
      if (Number(data.employeId) === Number(this.employe?.id)) {
        this.agentInstalle         = true;
        this.agentConnecte         = true;
        this.agentDernierPing      = new Date();
        this.agentLancementEnCours = false;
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


  // ── charger settings ───────────────────────────────────────────────────────

   this.settingsService.getSettings().subscribe({
    next: (settings) => {
      this.settings = settings;
    },
    error: (err) => console.error('❌ Erreur chargement settings:', err)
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


private _pingLauncher() {
  this.SocketService.pingLauncher().subscribe({
    next: (res: any) => {
      if (res?.status === 'ok') {
        this.agentInstalle = true;
        localStorage.setItem('iowatch_agent_installe', 'true');
      }
      // Si le launcher ne répond pas 'ok' mais qu'on sait qu'il est installé → garder true
      this.mettreAJourEtatAgent();
      this.cdr.detectChanges();
    },
    error: () => {
      // Launcher pas en cours d'exécution, mais peut être installé sur disque
      // → ne PAS écraser agentInstalle si localStorage dit qu'il est installé
      if (localStorage.getItem('iowatch_agent_installe') !== 'true') {
        this.agentInstalle = false;
      }
      this.agentConnecte = false;
      this.mettreAJourEtatAgent();
      this.cdr.detectChanges();
    }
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

//════════════════════════ verification de connection agent ══════════════════════════════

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
 
  // Étape 1 — Launcher présent ?
  this.SocketService.pingLauncher().subscribe({
    next: (launcherRes: any) => {
      const launcherOk = launcherRes?.status === 'ok';

      if (launcherOk) {
        this.agentInstalle = true;
        localStorage.setItem('iowatch_agent_installe', 'true');
      } else {
        // Launcher ne répond pas → vérifier si on sait qu'il est installé
        if (localStorage.getItem('iowatch_agent_installe') !== 'true') {
          this.agentInstalle = false;
        }
        // Launcher pas actif → agent forcément déconnecté
        this.agentConnecte            = false;
        this.agentSessionActif        = false;
        this.agentDernierPing         = null;
        this.agentVerificationEnCours = false;
        this.mettreAJourEtatAgent();
        this.cdr.detectChanges();
        return;
      }
 
      // Étape 2 — Agent connecté au socket ?
      this.SocketService.pingAgent(this.employe.id).subscribe({
        next: (status: any) => {
          this.ngZone.run(() => {
            this.agentConnecte = status?.connecte === true;
            if (this.agentConnecte) this.agentDernierPing = new Date();
            else this.agentDernierPing = null;
 
            const actifEmploye     = status?.actifEmploye === true;
            const agentEnPause     = status?.en_pause     === true;
            const statusJourneeId  = status?.journeeId    ?? null;
            const currentJourneeId = this.currentJournee?.id ?? this.currentJournee?.documentId ?? null;
 
            if (currentJourneeId != null && statusJourneeId != null) {
              this.agentSessionActif =
                (actifEmploye || agentEnPause) &&
                Number(statusJourneeId) === Number(currentJourneeId);
            } else {
              this.agentSessionActif = actifEmploye || agentEnPause;
            }

            this.agentVerificationEnCours   = false;
            this.mettreAJourEtatAgent();
            this.cdr.detectChanges();
          });
        },
        error: () => {
      
          this.agentConnecte            = false;
          this.agentSessionActif        = false;
          this.agentDernierPing         = null;
          this.agentVerificationEnCours = false;
          this.mettreAJourEtatAgent();
          this.cdr.detectChanges();
        }
      });
    },
    error: () => {
      // Launcher injoignable → garder agentInstalle si localStorage le confirme
      if (localStorage.getItem('iowatch_agent_installe') !== 'true') {
        this.agentInstalle = false;
      }
      this.agentConnecte            = false;
      this.agentSessionActif        = false;
      this.agentVerificationEnCours = false;
      this.mettreAJourEtatAgent();
      this.cdr.detectChanges();
    }
  });
}


// ══════════════════════════════ Ouverture / fermuture agent  ════════════════════════════════

OuvrirAgent() {
  if (this.agentLancementEnCours) {
    this.notification?.show('Agent En Cours d\'execution', 'Connexion en attente');
    return;
}
  this.agentLancementEnCours = true;

  this.SocketService.lancerAgentViaLauncher().subscribe({
    next: (res: any) => {

      if (res?.status === 'launched') {
        this.notification?.show('Agent lancé', 'Connexion en cours…');
        this._attendreConnexionAgent(0);

      } else if (res?.status === 'already_running') {
        // Agent déjà lancé → afficher sa fenêtre
        this.SocketService.ouvrirConsoleAgent(this.employe?.id);
        this.agentLancementEnCours = false;
        setTimeout(() => this.verifierAgentEnTempsReel(), 1000);

      } else {
        // Erreur lancement (ex: agent.py introuvable)
        this.agentLancementEnCours = false;
        this.logoutMessage = res?.message ?? 'Erreur lors du lancement.';
        this.showLogoutToast = true;
        setTimeout(() => this.showLogoutToast = false, 4000);
        this.cdr.detectChanges();
      }
    },
    error: () => {
      // Launcher absent → re-vérifier sans mettre agentInstalle = false
      this.agentLancementEnCours = false;
      this._pingLauncher();
      this.cdr.detectChanges();
    }
  });
}

// ✅ NOUVELLE MÉTHODE — polling toutes les 2s jusqu'à agentConnecte = true
private _attendreConnexionAgent(tentative: number) {
  const MAX_TENTATIVES = 10;   
  const INTERVALLE_MS  = 5000;

  if (tentative >= MAX_TENTATIVES) {

    this.agentLancementEnCours = false;
    this.logoutMessage = 'L\'agent n\'a pas répondu. Vérifiez qu\'il est bien lancé.';
    this.showLogoutToast = true;
    setTimeout(() => this.showLogoutToast = false, 5000);
    this.cdr.detectChanges();
    return;
  }

  setTimeout(() => {

    if (this.agentConnecte) {
      this.agentLancementEnCours = false;
      this.cdr.detectChanges();
      return;
    }

    if (!this.employe?.id) {
      this._attendreConnexionAgent(tentative + 1);
      return;
    }

    this.SocketService.pingAgent(this.employe.id).subscribe({
      next: (status: any) => {
        this.ngZone.run(() => {
          this.agentConnecte = status?.connecte === true;

          if (this.agentConnecte) {
            // ✅ Connecté !
            this.agentLancementEnCours = false;
            this.agentDernierPing      = new Date();
            const actif    = status?.actifEmploye === true;
            const enPause  = status?.en_pause     === true;
            const jId      = status?.journeeId    ?? null;
            const cId      = this.currentJournee?.id ?? this.currentJournee?.documentId ?? null;
            if (cId != null && jId != null) {
              this.agentSessionActif = (actif || enPause) && Number(jId) === Number(cId);
            } else {
              this.agentSessionActif = actif || enPause;
            }
            this.mettreAJourEtatAgent();
            this.cdr.detectChanges();
          } else {
            // Pas encore connecté → réessayer
            this._attendreConnexionAgent(tentative + 1);
          }
        });
      },
      error: () => {
        // Timeout ping → réessayer
        this._attendreConnexionAgent(tentative + 1);
      }
    });
  }, INTERVALLE_MS);
}
 

FermerAgent() {
  if (this.agentFermetureEnCours || !this.agentConnecte) return;
  this.agentFermetureEnCours = true;
 
  // ✅ Demander fermeture propre via socket (agent peut bloquer si surveillance)
  this.SocketService.fermerAgent(this.employe?.id);
 
  // Timeout de sécurité : si pas de réponse en 4s → forcer via launcher
  setTimeout(() => {
    if (!this.agentFermetureEnCours) return; // déjà résolu
    // Agent n'a pas répondu → forcer kill via launcher
    this.SocketService.arreterAgentViaLauncher().subscribe({
      next: () => {
        this.agentConnecte            = false;
        this.agentSessionActif        = false;
        this.agentFermetureEnCours    = false;
        this.agentDernierPing         = null;
        this.mettreAJourEtatAgent();
        this.cdr.detectChanges();
      },
      error: () => { this.agentFermetureEnCours = false; }
    });
  }, 4000);
}


// ══════════════════════════════restaurer Journée à minuit ════════════════════════════════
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

  // ════════════════════════ vérification du journee ══════════════════════════════════════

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

 // ════════════════════════════════ check les pauses ═══════════════════════════════════════

checkPauseEnCours() {
  if (!this.currentJournee) return;
  this.pauseEnCoursLoading = true;

  this.PauseService.getPausesByJournee(this.currentJournee.id).subscribe({
    next: (res: any) => {
      const pauses = res?.data ?? [];
      const now    = new Date();

  
      const pauseActive = pauses.find((p: any) =>
        p.statut === 'Approuvé' && new Date(p.dateFin) > now
      ) ?? null;

     
      const pauseEnRetardBDD = pauses.find((p: any) =>
        p.statut === 'Approuvé' && new Date(p.dateFin) <= now
      ) ?? null;

  
      const pausePending = pauses.find((p: any) =>
        p.statut === 'En attente'
      ) ?? null;

     
      this.pauseEnCours = pauseActive ?? pauseEnRetardBDD ?? pausePending;

      if (pauseActive) {
     
        this.pauseEnRetard = false;
        if (this.retardInterval) { clearInterval(this.retardInterval); this.retardInterval = null; }
        this.retardDuree = 0;
        this.startPauseTimer(new Date(pauseActive.dateFin));
        if (this.workInterval) clearInterval(this.workInterval);

      } else if (pauseEnRetardBDD) {
       
        this.pauseEnRetard = true;
        this.pauseRestant  = '00:00';
        if (this.pauseInterval) { clearInterval(this.pauseInterval); this.pauseInterval = null; }
        if (this.workInterval)  clearInterval(this.workInterval);

       
        const dejaEcoule = Math.floor(
          (now.getTime() - new Date(pauseEnRetardBDD.dateFin).getTime()) / 1000
        );
        this.retardDuree = dejaEcoule;

        
        if (this.retardInterval) clearInterval(this.retardInterval);
        this.retardInterval = setInterval(() => {
          this.retardDuree++;
          this.cdr.detectChanges();
        }, 1000);

      } else if (pausePending) {
       
        this.pauseEnRetard = false;
        if (this.pauseInterval) { clearInterval(this.pauseInterval); this.pauseInterval = null; }

      } else {
       
        this.pauseEnRetard = false;
        if (this.pauseInterval) { clearInterval(this.pauseInterval); this.pauseInterval = null; }
        if (this.retardInterval){ clearInterval(this.retardInterval); this.retardInterval = null; }
        this.retardDuree = 0;
      }

      this.pauseEnCoursLoading = false;
      this.cdr.detectChanges();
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

  // ───────────────────────────── Timer pause  ──────────────────────────────────────────────────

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

  //══════════════════════════════════════════════════════════════════════════════════════════
  // ═══════════════════════════════════ Contact admin ═══════════════════════════════════════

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
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // ═══════════════════════════════════ Activités du jour ═════════════════════════════════════

 
// ✅ Durée totale de la session (arrivée → sortie)
getSessionDuree(): string {
  if (!this.currentJournee?.dateDebut || !this.currentJournee?.dateFin) return '';
  const diff = Math.floor(
    (new Date(this.currentJournee.dateFin).getTime() - new Date(this.currentJournee.dateDebut).getTime()) / 60000
  );
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}
  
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


// ═════════════════════════ calculerMetriques() ════════════════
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

      if (total === 0) {
        this.tauxPonctualite = -1;
      } else {
        const sansRetard = journees.filter((j: any) => !j.Retard && !j.retard).length;
        this.tauxPonctualite = Math.round((sansRetard / total) * 100);
      }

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

// ──────────────────── getTauxClass() ──────────────────────
getTauxClass(): string {
  if (this.tauxPonctualite === -1) return 'taux-neutral';
  if (this.tauxPonctualite >= 80)  return 'taux-green';
  if (this.tauxPonctualite >= 50)  return 'taux-yellow';
  return 'taux-red';
}

//══════════════════════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════installer agent () ═══════════════════════════════════

installerAgent() {

  const url  = 'http://localhost:1337/uploads/IO_Watch_Agent_Setup_eb73e88636.exe';
  const link = document.createElement('a');
  link.href     = url;
  link.download = 'IOWatch-Agent-Setup.exe';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
 
  this.notification?.show(
    'Téléchargement lancé',
    'Installez l\'agent, puis redémarrez le PC. Le launcher démarrera automatiquement.'
  );
  this.agentInstalle = true;
  localStorage.setItem('iowatch_agent_installe', 'true');
  
}

  private traiterStatutAgent(data: any) {
  const employeId = Number(data?.employeId ?? data?.employeeId ?? data?.employe?.id);
  if (this.employe?.id && employeId && employeId !== this.employe.id) return;
 
  const actif       = data?.actif   === true || data?.actif   === 'true';
  const agentEnPause= data?.en_pause === true || data?.en_pause === 'true'; // ✅ NOUVEAU
  const journeeId   = data?.journeeId ?? null;
 
  this.agentInstalle              = true;
  this.agentConnecte              = true;
 
  if (this.currentJournee && !this.currentJournee.dateFin) {
    const currentId = this.currentJournee.documentId ?? this.currentJournee.id ?? null;
    if (journeeId != null && currentId != null) {
      // ✅ Session active si actif OU en pause
      this.agentSessionActif =
        (actif || agentEnPause) && Number(journeeId) === Number(currentId);
    } else {
      this.agentSessionActif = actif || agentEnPause;
    }
  } else {
    this.agentSessionActif = false;
  }
 
  this.mettreAJourEtatAgent();
}

  private mettreAJourEtatAgent() {
  }

  

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // ═══════════════════════════════════ Projets affectés ══════════════════════════════════════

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

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // ═══════════════════════════════════ Pointage arrivée ══════════════════════════════════════


getPointageArriveeTitle(): string {
    if (this.isWeekend()) return 'Désactivé le weekend';
    if (this.isEnConge()) return 'Vous êtes en congé';
    if (!this.agentInstalle) return 'L\'agent doit être installé avant le pointage';
    if (!this.agentConnecte) return 'L\'agent doit être connecté à l\'application avant le pointage';
    if(this.getProjetsActifs().length === 0 ) return 'Aucun projet actif - contactez votre administrateur';
    return 'Pointer votre arrivée';
  }

  isWeekend(): boolean {
    const jour = new Date().getDay();
    return jour === 0 || jour === 6;
  }

isEnConge(): boolean {
  const conges = this.employe?.conges ?? [];
  if (!conges.length) return false;

  const now   = new Date();
 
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
   if(this.getProjetsActifs().length === 0 ) return 'Aucun projet actif - contactez votre administrateur';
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
        ? this.JourneeService.createSoldePauseInitial(journeeId, { pauseRapide: this.settings?.soldepauserapide || 2, PauseDejeuner: this.settings?.soldepausedejeuner || 1, Autre: '' })
        : of(null);
    })
  ).subscribe({
    next: (res: any) => {
      this.soldePause = res?.data ?? null;
      this.arriveToast = true;
      setTimeout(() => this.arriveToast = false, 2000);
      this.checkCurrentPointage(this.employe.id);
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

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // ═══════════════════════════════════ Rapport & sortie ══════════════════════════════════════

  readonly dureesRapport: { label: string; minutes: number }[] = [
  { label: '15 min',  minutes: 15  },
  { label: '30 min',  minutes: 30  },
  { label: '45 min',  minutes: 45  },
  { label: '1h',      minutes: 60  },
  { label: '1h 15 ',  minutes: 75  },
  { label: '1h 30',   minutes: 90  },
  { label: '1h 45 ',  minutes: 105 },
  { label: '2h',      minutes: 120 },
  { label: '2h 15 ',  minutes: 135 }, 
  { label: '2h 30',   minutes: 150 },
  { label: '2h 45 ',  minutes: 165 },
  { label: '3h',      minutes: 180 },
  { label: '3h 15 ',  minutes: 195 }, 
  { label: '3h 30',   minutes: 210 },
  { label: '3h 45 ',  minutes: 225 },
  { label: '4h',      minutes: 240 },
  { label: '4h 15',   minutes: 255 },
  { label: '4h 30',   minutes: 270 },
  { label: '4h 45',   minutes: 285 },
  { label: '5h',      minutes: 300 },
  { label: '5h 15',   minutes: 315 },
  { label: '5h 30',   minutes: 330 },
  { label: '5h 45',   minutes: 345 },
  { label: '6h',      minutes: 360 },
  { label: '6h 15',   minutes: 375 },
  { label: '6h 30',   minutes: 390 },
  { label: '6h 45',   minutes: 405 },
  { label: '7h',      minutes: 420 },
  { label: '7h 15',   minutes: 435 },
  { label: '7h 30',   minutes: 450 },
  { label: '7h 45',   minutes: 465 },
  { label: '8h',      minutes: 480 },
];

getWorkingTimeMinutes(): number {
  if (!this.workingTime || this.workingTime === '00:00:00') return 0;
  const parts = this.workingTime.split(':').map(Number);
  return parts[0] * 60 + parts[1]; 
}
 

getTotalMinutes(): number {
  return this.projetsRapport.reduce((total, p) => total + (p.heures || 0), 0);
}

getTotalHeures(): string {
  const total = this.getTotalMinutes();
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}

isTotalDepasse(): boolean {
  return this.getTotalMinutes() > this.getWorkingTimeMinutes();
}
 
getDepassementMessage(): string {
  const totalMin   = this.getTotalMinutes();
  const workMin    = this.getWorkingTimeMinutes();
  const diffMin    = totalMin - workMin;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  const diffStr = h > 0 ? `${h}h ${m}min` : `${m} min`;
  return `Le total (${this.getTotalHeures()}) dépasse votre temps de travail (${this.workingTime}) de ${diffStr}.`;
}

selectDureeRapport(projet: any, minutes: number) {
  projet.heures     = minutes;
  projet.minutesStr = String(minutes);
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
  this.projetsRapport  = [{ projetId: '', description: '', heures: 0, minutesStr: '' }];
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
  this.projetsRapport.push({ projetId: '', description: '', heures: 0, minutesStr: '' });
}

  removeProjet(index: number) {
    this.projetsRapport.splice(index, 1);
  }


  submitRapportEtSortie() {
  const invalid = this.projetsRapport.some(p => !p.projetId || !p.description || !p.heures);
  if (invalid) {
    alert('Veuillez remplir tous les champs pour chaque projet.');
    return;
  }

  if (this.isTotalDepasse()) {
    alert(`⚠️ ${this.getDepassementMessage()}`);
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
    journee    : journeeId,
    DateRapport: new Date().toISOString()
  }).pipe(
    switchMap((rapportRes: any) => {
      const rapportId = rapportRes.data.id;
      const lignes$   = this.projetsRapport.map(p =>
        this.rapportService.createLigneRapport({
          description    : p.description,
          heuresTravaille: +(p.heures / 60).toFixed(2), 
          projet         : p.projetId,
          rapport        : rapportId
        })
      );
      return forkJoin(lignes$);
    }),
    switchMap(() =>
      this.JourneeService.updateJournee(journeeId, { dateFin: new Date().toISOString() })
    ),
    switchMap(() =>
      this.employeService.updateEmploye(this.employe.documentId, {
        nomComplet  : this.employe.nomComplet,
        phone       : this.employe.phone,
        poste       : this.employe.poste,
        departement : this.employe.departement,
        localisation: this.employe.localisation,
        statut      : 'Inactif'
      })
    )
  ).subscribe({
    next: () => {
      clearInterval(this.workInterval);
      if (this.currentJournee) {
        this.currentJournee = { ...this.currentJournee, dateFin: new Date().toISOString() };
      }
      this.soldePause        = null;
      this.workingTime       = '00:00:00';
      this.agentSessionActif = false;
      this.closeRapportDialog();
      this.calculerMetriques();
      this.sortirToast = true;
      setTimeout(() => this.sortirToast = false, 2000);
      this.SocketService.arreterAgent(this.employe.id);
      const journeeIdForCleanup = this.currentJournee?.id ?? this.currentJournee?.documentId;
      if (journeeIdForCleanup) {
        this.SocketService.nettoyerPausesSortie(this.employe.id, Number(journeeIdForCleanup));
      }
    },
    error: (err) => {
      console.error('❌ Erreur lors de la sortie:', err);
      if (err.error?.error) console.error('   → Détail Strapi:', err.error.error.message);
    }
  });
}
 

getDureeLabel(minutes: number): string {
  const found = this.dureesRapport.find(d => d.minutes === minutes);
  if (found) return found.label;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}

getProjetNom(projetId: string): string {
  const p = this.projetsDisponibles.find((d: any) => String(d.id) === String(projetId));
  return p?.titre ?? '';
}


  // ═══════════════════════════════════════════════════════════════════════════════════════
  // ════════════════════════════════════ Pause ════════════════════════════════════════════

raisons = [
  { label: 'Toilettes',      icon: 'fas fa-toilet',    type: 'rapide'   },
  { label: 'Pause café',     icon: 'fas fa-mug-hot',   type: 'rapide'   },
  { label: 'Pause déjeuner', icon: 'fas fa-utensils',  type: 'dejeuner' },
  { label: 'Pause prière',   icon: 'fas fa-pray',      type: 'rapide'   },
  { label: 'Pause cigarette',icon: 'fas fa-smoking', type: 'rapide'   },
  { label: 'Autre raison',   icon: 'fas fa-pen',       type: 'autre'    }
];

  getSoldeOffset(solde: number, max: number): number {
  if (!max) return 100;
  const pct = (solde / max) * 100;
  return 100 - pct;
}
 
// ✅ Heure de retour prévue (affichée en vert sous les durées)
getRetourPrevu(): string {
  if (!this.dureePause) return '--';
  const retour = new Date(Date.now() + this.dureePause * 60000);
  return `${retour.getHours().toString().padStart(2,'0')}:${retour.getMinutes().toString().padStart(2,'0')}`;
}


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

  DemanderPause() {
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

  //───────────────────────────────────────
  // ───────── Terminer pause ─────────────

  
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

  const dureeRetard = retard
    ? Math.floor((now.getTime() - datefinPrevue.getTime()) / 60000)
    : 0;

  this.PauseService.updatePause(id, {
    dateFin    : now.toISOString(),
    statut     : 'Terminé',
    retard     : retard,
    dureeRetard: dureeRetard 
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