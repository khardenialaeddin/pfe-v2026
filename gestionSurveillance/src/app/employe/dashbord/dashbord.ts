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
import { finalize, forkJoin, of, switchMap, timeout } from 'rxjs';
import { Rapport } from '../../Services2/rapport';
import { Pause } from '../../Services2/pause';
import { SocketService } from '../../Services2/socket-service';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { NotifDrawer } from '../../notif-drawer/notif-drawer';
import { HostListener } from '@angular/core';
import { Settings } from '../../settings';

registerLocaleData(localeFr, 'fr-FR');

@Component({
  selector: 'app-dashbord',
  imports: [CommonModule, RouterModule, FormsModule, Chatbot, CustomNotification, NotifDrawer],
  templateUrl: './dashbord.html',
  styleUrl: './dashbord.css',
})
export class DashbordEmp {

  // ─── État général ──────────────────────────────────────────
  currentJournee: any = null;
  resetTimeout: any;
  workingTime: string = '00:00:00';
  workInterval: any;
  currentTime: Date = new Date();
  timeInterval: any;
  pauseInterval: any;
  employe: any;
  user: any;
  today: Date = new Date();

  // ─── Métriques ─────────────────────────────────────────────
  heuresSemaine: string = '0h';
  tauxPonctualite: number = -1;
  rapportsSemaine: number = 0;
  projetsActifs: number = 0;

  // ─── Contact admin (modal existant) ────────────────────────
  displayContactModal = false;
  sujet = '';
  priority = 'Moyenne';
  messageContent = '';

  // ─── Toasts ────────────────────────────────────────────────
  arriveToast: boolean = false;
  sortirToast: boolean = false;
  pauseDemandeToast: boolean = false;
  showLogoutToast = false;
  logoutBlocked = false;
  logoutMessage = '';

  // ─── Pause ─────────────────────────────────────────────────
  pauseEnRetard: boolean = false;
  displayPauseModal = false;
  raisonPause: string = '';
  dureePause: number = 0;
  autreRaisonTexte: string = '';
  soldePause: any = null;
  pauseEnCours: any = null;
  pauseEnCoursLoading: boolean = false;
  pauseRestant: any;
  retardDuree: number = 0;
  retardInterval: any;

  // ─── Rapport ───────────────────────────────────────────────
  displayRapportModal = false;
  projetsRapport: { projetId: string; description: string; heures: number }[] = [];
  projetsDisponibles: any[] = [];

  // ─── Projets ───────────────────────────────────────────────
  projetsAfectes: any[] = [];
  rapportsParProjet: { [projetId: string]: any[] } = {};

  // ─── Agent ─────────────────────────────────────────────────
  agentInstalle: boolean = false;
  agentConnecte: boolean = false;
  agentSessionActif: boolean = false;
  agentTelechargementDemande: boolean = false;
  agentStatutMessage: string = "Installez et lancez l'agent pour autoriser le pointage.";
  agentVerificationEnCours: boolean = false;
  agentLancementEnCours: boolean = false;
  agentFermetureEnCours: boolean = false;
  agentDernierPing: Date | null = null;
  agentPollingInterval: any;
  agentDemarrageJourneeId: number | null = null;
  sortieSoumissionEnCours: boolean = false;

  // ─── Notifications ─────────────────────────────────────────
  drawerOpen: boolean = false;
  unreadCount: number = 0;

  // ─── Chat en direct ────────────────────────────────────────
  admins: any[] = [];
  adminSelectorOpen: boolean = false;
  chatSubjectModalOpen: boolean = false;
  chatSubjectDraft: string = '';
  chatSubjects: string[] = [];
  suggestedChatSubjects: string[] = [
    'Probleme technique',
    'Question urgente',
    "Besoin d'assistance",
    'Mise a jour projet'
  ];
  chatSubjectsByAdmin: Record<string, string[]> = {};
  selectedChatSubject: string = '';
  chatOpen: boolean = false;
  adminId: number | null = null;
  adminNom: string = 'Administrateur';
  settings: any = null;
  chatMessages: any[] = [];
  chatNewMessage: string = '';
  chatLoading: boolean = false;
  chatSending: boolean = false;
  chatUnreadCount: number = 0;
  chatUnreadBySubject: Record<string, number> = {};
  confirmDialogOpen: boolean = false;
  confirmDialogMessage: string = '';
  private confirmDialogActionForAll: (() => void) | null = null;
  private confirmDialogActionForMe: (() => void) | null = null;
  private chatSocketSub: any;

  @ViewChild('notif') notification!: CustomNotification;

  constructor(
    private ngZone: NgZone,
    private SocketService: SocketService,
    private PauseService: Pause,
    private rapportService: Rapport,
    private AffectationService: Affectation,
    private cdr: ChangeDetectorRef,
    private JourneeService: Journee,
    private messageService: MessageService,
    private settingsService: Settings,
    private employeService: EmployeService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  ToConges()    { this.router.navigate(['/employe/conges']);   }
  toPointages() { this.router.navigate(['/employe/pointage']); }
  toRapports()  { this.router.navigate(['/employe/rapport']);  }

  // ─── Logout ───────────────────────────────────────────────
  logout() {
    if (!isPlatformBrowser(this.platformId)) return;

    if (this.pauseEnCours) {
      this.logoutMessage = 'Terminez votre pause avant de vous déconnecter.';
      this.showLogoutToast = true;
      setTimeout(() => (this.showLogoutToast = false), 3500);
      return;
    }

    if (this.currentJournee && !this.currentJournee.dateFin) {
      this.logoutMessage = 'Pointez votre sortie avant de vous déconnecter.';
      this.showLogoutToast = true;
      setTimeout(() => (this.showLogoutToast = false), 3500);
      return;
    }

    this.executerLogout();
  }

  executerLogout() {
    if (this.workInterval)   clearInterval(this.workInterval);
    if (this.pauseInterval)  clearInterval(this.pauseInterval);
    if (this.timeInterval)   clearInterval(this.timeInterval);
    if (this.resetTimeout)   clearTimeout(this.resetTimeout);
    if (this.chatSocketSub)  this.chatSocketSub.unsubscribe();
    localStorage.removeItem('user');
    localStorage.removeItem('jwt');
    localStorage.removeItem('employe_theme');
    this.router.navigate(['/login']);
  }

  // ─── ngOnInit ─────────────────────────────────────────────
  ngOnInit() {
    this.currentJournee = null;
    if (!isPlatformBrowser(this.platformId)) return;

    const userData = localStorage.getItem('user');
    this.user = userData ? JSON.parse(userData) : null;

    if (!this.user) { this.router.navigate(['/login']); return; }

    const installedLocal    = localStorage.getItem('iowatch_agent_installe') === 'true';
    const downloadRequested = localStorage.getItem('iowatch_agent_download_requested') === 'true';
    this.agentInstalle              = installedLocal || downloadRequested;
    this.agentTelechargementDemande = false;
    this.agentConnecte              = false;
    this.agentSessionActif          = false;

    this.demarrerPollingAgent();

    this.settingsService.getSettings().subscribe({
      next: (res: any) => {
        const data = Array.isArray(res?.data) ? res.data[0] : (res?.data ?? res);
        this.settings = data || this.settings;
        this.cdr.detectChanges();
      }
    });

    this.timeInterval = setInterval(() => { this.currentTime = new Date(); }, 1000);

    // ── Agent prêt ───────────────────────────────────────────
    this.SocketService.onAgentPret().subscribe(() => {
      this.ngZone.run(() => {
        this.agentInstalle              = true;
        this.agentTelechargementDemande = false;
        localStorage.setItem('iowatch_agent_installe', 'true');
        this.mettreAJourEtatAgent();
        this.cdr.detectChanges();
      });
    });

    // ── Agent connecté ───────────────────────────────────────
    this.SocketService.onAgentConnecte().subscribe((data: any) => {
      this.ngZone.run(() => {
        if (Number(data.employeId) === Number(this.employe?.id)) {
          this.agentInstalle              = true;
          this.agentConnecte              = true;
          this.agentTelechargementDemande = false;
          this.agentLancementEnCours      = false;
          this.agentDernierPing           = new Date();
          localStorage.setItem('iowatch_agent_installe', 'true');
          this.mettreAJourEtatAgent();
          this.cdr.detectChanges();
        }
      });
    });

    // ── Statut agent ─────────────────────────────────────────
    this.SocketService.onAgentStatut().subscribe((data) => {
      this.ngZone.run(() => {
        this.traiterStatutAgent(data);
        this.cdr.detectChanges();
      });
    });

    this.SocketService.onAgentFerme().subscribe((data: any) => {
      if (Number(data?.employeId ?? this.employe?.id) !== Number(this.employe?.id)) return;
      this.ngZone.run(() => {
        this.agentConnecte         = false;
        this.agentSessionActif     = false;
        this.agentDernierPing      = null;
        this.agentFermetureEnCours = false;
        this.mettreAJourEtatAgent();
        this.cdr.detectChanges();
      });
    });

    this.SocketService.onFermetureBloquee().subscribe((data: any) => {
      if (Number(data?.employeId ?? this.employe?.id) !== Number(this.employe?.id)) return;
      this.ngZone.run(() => {
        this.agentFermetureEnCours = false;
        this.logoutMessage = data?.message || "Fermeture refusée : la surveillance est encore active.";
        this.showLogoutToast = true;
        setTimeout(() => (this.showLogoutToast = false), 4000);
        this.cdr.detectChanges();
      });
    });

    // ── Chargement employé ───────────────────────────────────
    this.employeService.getEmployeByEmail(this.user.email).subscribe({
      next: (employe) => {
        this.employe = employe;
        if (this.employe?.id) {
          this.loadChatUnreadCount();
          this.checkCurrentPointage(this.employe.id);
          this.resetJourneeAtMidnight();
          this.loadProjetsAfectes();
          this.calculerMetriques();
          this.verifierAgentEnTempsReel();
        }
      },
      error: (err) => console.error('❌ Erreur chargement employé:', err)
    });

    // ── Pause approuvée ──────────────────────────────────────
    this.SocketService.listenToNotifications('pause_approuvee').subscribe((data) => {
      if (Number(data.employeId) !== Number(this.employe?.id)) return;
      this.ngZone.run(() => {
        if (this.pauseEnCours) {
          this.pauseEnCours.statut  = 'Approuvé';
          this.pauseEnCours.dateFin = data.dateFin;
        }
        this.startPauseTimer(new Date(data.dateFin));
        if (this.workInterval) clearInterval(this.workInterval);
        this.SocketService.emitNotification('pause_debut', {
          employeId: this.employe.id,
          heure: new Date().toLocaleTimeString()
        });
        this.notification?.show('Pause approuvée', 'Votre pause a été acceptée !');
        this.cdr.detectChanges();
      });
    });

    // ── Pause refusée ────────────────────────────────────────
    this.SocketService.listenToNotifications('pause_refusee').subscribe((data) => {
      if (Number(data.employeId) !== Number(this.employe?.id)) return;
      this.ngZone.run(() => {
        if (this.pauseEnCours?.statut === 'En attente') this.pauseEnCours = null;
        this.notification?.show('Demande refusée', `Votre demande "${data.raison}" a été refusée.`);
        if (this.employe?.id) this.checkCurrentPointage(this.employe.id);
        this.cdr.detectChanges();
      });
    });

    // ── Nouveau message (drawer + chat) ──────────────────────
    // APRÈS
this.chatSocketSub = this.SocketService.listenToNotifications('nouvelle_message').subscribe((data: any) => {
  this.ngZone.run(() => {

    const pourMoi = Number(data?.destinataireId) === Number(this.user?.id);
    const vientDeAdmin = this.adminId !== null &&
                         Number(data?.expediteurId) === Number(this.adminId);

    // ── Badge drawer ─────────────────────────────────────────────────────────
    if (pourMoi && !this.drawerOpen && !this.chatOpen) {
      this.unreadCount = (this.unreadCount ?? 0) + 1;
      this.chatUnreadCount = (this.chatUnreadCount ?? 0) + 1;
      const subject = this.normalizeChatSubject(data?.sujet);
      this.chatUnreadBySubject[subject] = (this.chatUnreadBySubject[subject] ?? 0) + 1;
    }

    // ── Chat temps réel ──────────────────────────────────────────────────────
    if (this.chatOpen && (vientDeAdmin || pourMoi)) {
      // Éviter les doublons (mes propres messages déjà pushés)
      const dejaPresent = data.destinataireMessageId &&
        this.chatMessages.some(m => m.destinataireMessageId === data.destinataireMessageId);

      if (!dejaPresent && !data.sent) {
        this.chatMessages.push({
          sujet                : this.normalizeChatSubject(data?.sujet),
          contenu              : data.contenu ?? '',
          sent                 : false,
          estLu                : false,
          createdAt            : new Date().toISOString(),
          destinataireMessageId: data.destinataireMessageId ?? null
        });
        this.refreshChatSubjects(data?.sujet);
        if (data.destinataireMessageId) {
          this.messageService.setLu(data.destinataireMessageId).subscribe();
        }
        this.chatUnreadCount = 0;
        this.chatUnreadBySubject = {};
        this.scrollChatToBottom();
      }
    }

    if (pourMoi && !data.sent) {
      this.playIncomingMessageSound();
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
    if (this.timeInterval)         clearInterval(this.timeInterval);
    if (this.workInterval)         clearInterval(this.workInterval);
    if (this.pauseInterval)        clearInterval(this.pauseInterval);
    if (this.retardInterval)       clearInterval(this.retardInterval);
    if (this.resetTimeout)         clearTimeout(this.resetTimeout);
    if (this.chatSocketSub)        this.chatSocketSub.unsubscribe();
  }

  // ─── Polling agent ────────────────────────────────────────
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
          if (status?.installe === true) {
            this.agentInstalle = true;
            localStorage.setItem('iowatch_agent_installe', 'true');
          }

          this.agentConnecte = status?.connecte === true;
          this.agentDernierPing = this.agentConnecte ? new Date() : null;

          const actifEmploye    = status?.actifEmploye === true;
          const statusJourneeId = status?.journeeId ?? null;
          const currentJourneeId = this.getJourneeSocketId(this.currentJournee);

          if (currentJourneeId != null && statusJourneeId != null) {
            this.agentSessionActif = actifEmploye && Number(statusJourneeId) === Number(currentJourneeId);
          } else {
            this.agentSessionActif = actifEmploye;
          }

          if (this.agentSessionActif && currentJourneeId != null) {
            this.agentDemarrageJourneeId = Number(currentJourneeId);
          }

          if (
            this.agentConnecte &&
            this.currentJournee &&
            !this.currentJournee.dateFin &&
            !this.agentSessionActif
          ) {
            const journeeId = this.getJourneeSocketId(this.currentJournee);
            if (
              this.employe?.id &&
              journeeId != null &&
              Number(this.agentDemarrageJourneeId) !== Number(journeeId)
            ) {
              this.agentDemarrageJourneeId = Number(journeeId);
              this.SocketService.demarrerAgent(this.employe.id, Number(journeeId));
            }
          }

          this.agentTelechargementDemande = false;
          this.agentVerificationEnCours   = false;
          this.agentLancementEnCours      = false;
          if (!this.agentConnecte) this.agentFermetureEnCours = false;
          this.mettreAJourEtatAgent();
          this.cdr.detectChanges();
        });
      },
      error: () => {
        this.agentVerificationEnCours = false;
        this.agentLancementEnCours    = false;
        this.agentFermetureEnCours    = false;
        this.agentConnecte            = false;
        this.agentSessionActif        = false;
        this.agentDernierPing         = null;
        this.mettreAJourEtatAgent();
      }
    });
  }

  // ─── Reset minuit ─────────────────────────────────────────
  resetJourneeAtMidnight() {
    const now = new Date();
    const nextReset = new Date();
    nextReset.setHours(7, 0, 0, 0);
    if (now >= nextReset) nextReset.setDate(nextReset.getDate() + 1);

    this.resetTimeout = setTimeout(() => {
      if (this.currentJournee && !this.currentJournee.dateFin) {
        const journeeId  = this.currentJournee.documentId || this.currentJournee.id;
        const dateFin18h = new Date(this.currentJournee.dateDebut);
        dateFin18h.setHours(18, 0, 0, 0);
        this.JourneeService.updateJournee(journeeId, { dateFin: dateFin18h.toISOString() }).subscribe({
          next: () => console.log('✅ Journée clôturée automatiquement à 18h00'),
          error: (err) => console.error('❌ Erreur clôture automatique:', err)
        });
      }

      this.currentJournee    = null;
      this.pauseEnCours      = null;
      this.soldePause        = null;
      this.agentSessionActif = false;
      this.agentDemarrageJourneeId = null;
      this.workingTime       = '00:00:00';
      this.pauseRestant      = '00:00';
      this.pauseEnRetard     = false;
      clearInterval(this.workInterval);
      if (this.pauseInterval) clearInterval(this.pauseInterval);

      this.resetJourneeAtMidnight();
    }, nextReset.getTime() - now.getTime());
  }

  // ─── Vérification pointage ────────────────────────────────
  checkCurrentPointage(employeId: any) {
    if (!employeId) return;
    const today = new Date().toISOString().split('T')[0];

    this.JourneeService.getTodayPointage(employeId, today).subscribe({
      next: (res) => {
        this.currentJournee = res;
        this.soldePause     = this.currentJournee?.soldes_pause;

        if (this.currentJournee) {
          const debutJour = new Date(this.currentJournee.dateDebut).toISOString().split('T')[0];

          if (debutJour < today && !this.currentJournee.dateFin) {
            const journeeId  = this.currentJournee.documentId || this.currentJournee.id;
            const dateFin18h = new Date(this.currentJournee.dateDebut);
            dateFin18h.setHours(18, 0, 0, 0);
            console.warn('⚠️ Journée précédente non clôturée — correction automatique');

            this.JourneeService.updateJournee(journeeId, { dateFin: dateFin18h.toISOString() }).pipe(
              switchMap(() => this.employeService.updateEmploye(this.employe.documentId, {
                nomComplet: this.employe.nomComplet, phone: this.employe.phone,
                poste: this.employe.poste, departement: this.employe.departement,
                localisation: this.employe.localisation, statut: 'Inactif'
              }))
            ).subscribe({
              next: () => {
                this.employe.statut    = 'Inactif';
                this.currentJournee    = null;
                this.soldePause        = null;
                this.agentSessionActif = false;
                this.agentDemarrageJourneeId = null;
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

    this.PauseService.getPausesByJournee(this.currentJournee.id)
      .pipe(timeout(8000), finalize(() => { this.pauseEnCoursLoading = false; }))
      .subscribe({
        next: (res: any) => {
          const pauses        = res?.data ?? [];
          const pausePending  = pauses.find((p: any) => p.statut === 'En attente') ?? null;
          const pauseApproved = pauses.find((p: any) =>
            p.statut === 'Approuvé' && new Date(p.dateFin) > new Date()
          ) ?? null;

          this.pauseEnCours = pauseApproved ?? pausePending;

          if (this.pauseEnCours?.statut === 'Approuvé') {
            this.startPauseTimer(new Date(this.pauseEnCours.dateFin));
            if (this.workInterval) clearInterval(this.workInterval);
          } else {
            if (this.pauseInterval) clearInterval(this.pauseInterval);
            this.pauseInterval = null;
          }
        },
        error: (err) => console.error('❌ Erreur pause en cours:', err)
      });
  }

  // ─── Timers ───────────────────────────────────────────────
  startWorkTimer(startTime: Date) {
    if (this.workInterval) clearInterval(this.workInterval);
    this.workInterval = setInterval(() => {
      if (this.pauseEnCours?.statut === 'Approuvé') return;
      const diff = Math.floor((new Date().getTime() - startTime.getTime()) / 1000);
      const h    = Math.floor(diff / 3600).toString().padStart(2, '0');
      const m    = Math.floor((diff % 3600) / 60).toString().padStart(2, '0');
      const s    = Math.floor(diff % 60).toString().padStart(2, '0');
      this.workingTime = `${h}:${m}:${s}`;
    }, 1000);
  }

  startPauseTimer(dateFin: Date) {
    if (this.pauseInterval) clearInterval(this.pauseInterval);
    this.pauseInterval = setInterval(() => {
      const diff = dateFin.getTime() - new Date().getTime();
      if (diff <= 0) {
        clearInterval(this.pauseInterval);
        this.pauseInterval = null;
        this.pauseRestant  = '00:00';
        this.pauseEnRetard = true;
        this.retardDuree   = 0;
        if (this.retardInterval) clearInterval(this.retardInterval);
        this.retardInterval = setInterval(() => {
          this.retardDuree++;
          this.cdr.detectChanges();
        }, 1000);
        return;
      }
      const minutes  = Math.floor(diff / 60000);
      const secondes = Math.floor((diff % 60000) / 1000);
      this.pauseRestant = `${String(minutes).padStart(2, '0')}:${String(secondes).padStart(2, '0')}`;
    }, 1000);
  }

  formatRetard(): string {
    const m = Math.floor(this.retardDuree / 60);
    const s = this.retardDuree % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ─── Contact admin (modal existant) ──────────────────────
  showContactDialog() { this.displayContactModal = true; }

  closeContactDialog() {
    this.displayContactModal = false;
    this.sujet               = '';
    this.messageContent      = '';
  }

  closeContactDialogOnOverlay(event: any) {
    if (event.target.classList.contains('modal-overlay')) this.closeContactDialog();
  }

sendAdminMessage() {
  this.employeService.GetAdmin().subscribe({
    next: (res: any) => {
      const list = this.extractAdmins(res);
      if (!list?.length) return;

      const admin = list[0];

      const messagePayload = {
        sujet: this.sujet,
        contenu: this.messageContent,
        priorite: this.priority.toLowerCase(),
        dateEnvoi: new Date().toISOString(),
        expediteur: this.user?.id 
      };

      this.messageService.createMessage(messagePayload).subscribe({
        next: (res) => {
          const createdMessageId = res.data.id;
          this.messageService.createDestinataireMessage({
            estLu: false,
            message: createdMessageId,
            destinataire: admin.id
          }).subscribe({
            next: () => {
              this.SocketService.emitNotification('nouvelle_message', {
                expediteurId  : this.user?.id,
                destinataireId: admin.id,
                employeNom    : this.employe?.nomComplet,
                messageId     : createdMessageId,
                sujet         : this.sujet
              });
              this.closeContactDialog();
              this.resetForm();
            },
            error: (err) => console.error('Erreur lien destinataire', err)
          });
        },
        error: (err) => console.error('Erreur création message', err)
      });
    },
    error: (err) => console.error('Erreur récupération Admin', err)
  });
}

resetForm() {
  this.sujet          = '';
  this.messageContent = '';
  this.priority       = 'Moyenne';
}

setQuickMessage(text: string) {
  this.sujet = text;
  switch (text) {
    case 'Problème technique':
      this.messageContent = "Je rencontre un problème technique qui m'empêche de travailler correctement."; break;
    case 'Question urgente':
      this.messageContent = "J'ai une question urgente concernant le projet en cours."; break;
    case "Besoin d'assistance":
      this.messageContent = "J'aurais besoin d'assistance pour continuer mon travail."; break;
    case 'Mise à jour projet':
      this.messageContent = "Je voudrais partager une mise à jour importante sur mon projet."; break;
    default:
      this.messageContent = '';
  }
}

private extractAdmins(res: any): any[] {
  const users = res?.data ?? res ?? [];
  return users.filter((u: any) =>
    u?.blocked !== true &&
    (
      u?.fonction?.toLowerCase?.() === 'admin' ||
      u?.role?.name?.toLowerCase?.() === 'admin'
    )
  );
}


  // ─── Chat en direct ───────────────────────────────────────
openChat() {
  this.loadChatUnreadCount();
  this.employeService.GetAdmin().subscribe({
    next: (res: any) => {
      const admins = this.extractAdmins(res);
      this.admins = admins;

      if (!admins.length) {
        console.error('❌ Aucun admin trouvé');
        return;
      }

      if (admins.length === 1) {
        this.selectAdminForChat(admins[0]);
        return;
      }

      this.adminSelectorOpen = true;
    },
    error: (err) => console.error('❌ Erreur récupération admin:', err)
  });
}

loadChatUnreadCount() {
  if (!this.user?.id) return;

  this.messageService.getMessagesByDestinataire(this.user.id).subscribe({
    next: (res: any) => {
      const items = res?.data ?? [];
      const unreadItems = items.filter((dm: any) => !dm?.estLu);
      this.chatUnreadCount = unreadItems.length;
      this.chatUnreadBySubject = unreadItems.reduce((acc: Record<string, number>, dm: any) => {
        const subject = this.normalizeChatSubject(dm?.message?.sujet);
        acc[subject] = (acc[subject] ?? 0) + 1;
        return acc;
      }, {});
      this.cdr.detectChanges();
    }
  });
}

closeAdminSelector() {
  this.adminSelectorOpen = false;
}

selectAdminForChat(admin: any) {
  this.adminId  = admin.id;
  this.adminNom = admin.nomComplet ?? admin.username ?? admin.email ?? 'Administrateur';
  this.adminSelectorOpen = false;
  this.chatSubjectDraft = '';
  this.chatMessages = [];
  this.chatSubjects = this.getStoredSubjectsForAdmin(this.adminId);
  this.selectedChatSubject = '';
  this.chatSubjectModalOpen = true;
  this.loadChatConversation(false);
}

closeChatSubjectModal() {
  this.chatSubjectModalOpen = false;
}

confirmChatSubject(event?: Event) {
  event?.stopPropagation();
  const subject = this.normalizeChatSubject(this.chatSubjectDraft);
  if (!subject) return;

  this.selectedChatSubject = subject;
  this.refreshChatSubjects(subject);
  this.storeSubjectForCurrentAdmin(subject);
  if (!this.chatSubjects.includes(subject)) {
    this.chatSubjects = [subject, ...this.chatSubjects];
  }

  this.chatSubjectModalOpen = false;
  this.chatOpen = true;
  this.cdr.detectChanges();
  this.loadChatConversation(true);
  setTimeout(() => {
    this.chatOpen = true;
    this.refreshChatSubjects(subject);
    this.cdr.detectChanges();
  }, 0);
}

openExistingChatSubject(subject: string) {
  if (!subject) return;
  const normalizedSubject = this.normalizeChatSubject(subject);
  this.selectedChatSubject = normalizedSubject;
  this.chatSubjectDraft = normalizedSubject;
  this.refreshChatSubjects(normalizedSubject);
  this.chatSubjectModalOpen = false;
  this.chatOpen = true;
  this.loadChatConversation(true);
  this.scrollChatToBottom();
}

selectChatSubject(subject: string) {
  this.selectedChatSubject = this.normalizeChatSubject(subject);
  this.scrollChatToBottom();
}

getFilteredChatMessages(): any[] {
  if (!this.selectedChatSubject) return this.chatMessages;
  return this.chatMessages.filter((msg: any) => this.normalizeChatSubject(msg.sujet) === this.selectedChatSubject);
}

openNewChatSubject(event?: Event) {
  event?.stopPropagation();
  this.chatOpen = false;
  this.chatSubjectDraft = '';
  setTimeout(() => {
    this.chatSubjectModalOpen = true;
    this.cdr.detectChanges();
  }, 0);
}

  closeChat() {
    this.chatOpen = false;
  }

  loadChatConversation(markAsRead: boolean = false) {
    if (!this.adminId || !this.user?.id) return;
    this.chatLoading = true;

    // Les deux sens : moi→admin et admin→moi
    const sent$ = this.messageService.getConversation(this.user.id, this.adminId);
    const recv$ = this.messageService.getConversation(this.adminId, this.user.id);

    forkJoin([sent$, recv$]).subscribe({
      next: ([sentRes, recvRes]: any) => {
        const sent = (sentRes.data ?? []).map((dm: any) => ({
          contenu   : dm.message?.contenu ?? '',
          sujet     : this.normalizeChatSubject(dm.message?.sujet),
          sent      : true,
          estLu     : dm.estLu ?? false,
          createdAt : dm.createdAt,
          destinataireMessageId: dm.documentId ?? dm.id
        }));

        const recv = (recvRes.data ?? []).map((dm: any) => ({
          contenu   : dm.message?.contenu ?? '',
          sujet     : this.normalizeChatSubject(dm.message?.sujet),
          sent      : false,
          estLu     : dm.estLu ?? false,
          createdAt : dm.createdAt,
          destinataireMessageId: dm.documentId ?? dm.id
        }));

        // Marquer les reçus non lus comme lus
        if (markAsRead) {
          (recvRes.data ?? [])
            .filter((dm: any) => !dm.estLu)
            .forEach((dm: any) => {
              this.messageService.setLu(dm.documentId ?? dm.id).subscribe();
            });
          this.chatUnreadCount = 0;
          this.chatUnreadBySubject = {};
        }

        this.chatMessages = [...sent, ...recv].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
        const hiddenIds = new Set(this.getHiddenChatMessageIds());
        const hiddenSubjects = new Set(this.getHiddenChatSubjects().map((s: string) => this.normalizeChatSubject(s)));
        this.chatMessages = this.chatMessages.filter((m: any) =>
          !hiddenIds.has(String(m.destinataireMessageId)) &&
          !hiddenSubjects.has(this.normalizeChatSubject(m.sujet))
        );
        this.refreshChatSubjects(this.selectedChatSubject);
        if (!this.selectedChatSubject && this.chatSubjects.length) {
          this.selectedChatSubject = this.chatSubjects[0];
        } else if (this.selectedChatSubject && !this.chatSubjects.includes(this.selectedChatSubject)) {
          this.chatSubjects = [this.selectedChatSubject, ...this.chatSubjects];
        }

        this.chatLoading = false;
        this.scrollChatToBottom();
        this.cdr.detectChanges();
      },
      error: () => { this.chatLoading = false; }
    });
  }

  sendChatMessage() {
    const contenu = this.chatNewMessage.trim();
    if (!contenu || this.chatSending || !this.adminId) return;
    this.chatSending = true;

    const messagePayload = {
      sujet     : this.normalizeChatSubject(this.selectedChatSubject),
      contenu,
      priorite  : 'normale',
      dateEnvoi : new Date().toISOString(),
      expediteur: this.user?.id  
    };

    this.messageService.createMessage(messagePayload).subscribe({
      next: (res: any) => {
        const createdId = res.data.id;
        this.messageService.createDestinataireMessage({
          estLu       : false,
          message     : createdId,
          destinataire: this.adminId
        }).subscribe({
          next: (dmRes: any) => {
            this.chatMessages.push({
              sujet     : this.normalizeChatSubject(this.selectedChatSubject),
              contenu,
              sent      : true,
              estLu     : false,
              createdAt : new Date().toISOString(),
              destinataireMessageId: dmRes.data?.documentId ?? dmRes.data?.id
            });

            this.refreshChatSubjects(this.selectedChatSubject);

            this.SocketService.emitNotification('nouvelle_message', {
              expediteurId  : this.user?.id,
              destinataireId: this.adminId,
              destinataireMessageId: dmRes.data?.documentId ?? dmRes.data?.id,
              contenu,
              sujet    : this.normalizeChatSubject(this.selectedChatSubject),
              employeNom: this.employe?.nomComplet
            });

            this.chatNewMessage = '';
            this.chatSending    = false;
            this.scrollChatToBottom();
            this.cdr.detectChanges();
          },
          error: () => { this.chatSending = false; }
        });
      },
      error: () => { this.chatSending = false; }
    });
  }

  onChatKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendChatMessage();
    }
  }

  scrollChatToBottom() {
    setTimeout(() => {
      const el = document.getElementById('chat-messages-end');
      el?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  formatChatTime(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  }

  formatChatDate(dateStr: string): string {
    const d         = new Date(dateStr);
    const today     = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === today.toDateString())     return "Aujourd'hui";
    if (d.toDateString() === yesterday.toDateString()) return 'Hier';
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }

  shouldShowChatDate(index: number, messages: any[] = this.chatMessages): boolean {
    if (index === 0) return true;
    return new Date(messages[index].createdAt).toDateString() !==
           new Date(messages[index - 1].createdAt).toDateString();
  }

  normalizeChatSubject(subject?: string): string {
    const value = `${subject ?? ''}`.trim();
    return value && value.toLowerCase() !== 'chat' ? value : 'Sans sujet';
  }

  getChatSubjectsStorageKey(adminId?: number | null): string {
    return `chat_subjects_admin_${adminId ?? 'unknown'}`;
  }

  getStoredSubjectsForAdmin(adminId?: number | null): string[] {
    if (!isPlatformBrowser(this.platformId) || !adminId) return [];

    try {
      const raw = localStorage.getItem(this.getChatSubjectsStorageKey(adminId));
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map((s: any) => this.normalizeChatSubject(s)) : [];
    } catch {
      return [];
    }
  }

  saveStoredSubjectsForAdmin(subjects: string[], adminId?: number | null): void {
    if (!isPlatformBrowser(this.platformId) || !adminId) return;
    localStorage.setItem(
      this.getChatSubjectsStorageKey(adminId),
      JSON.stringify(Array.from(new Set(subjects.map((s: any) => this.normalizeChatSubject(s)))))
    );
  }

  storeSubjectForCurrentAdmin(subject: string): void {
    const normalized = this.normalizeChatSubject(subject);
    if (!this.adminId) return;
    const next = [normalized, ...this.getStoredSubjectsForAdmin(this.adminId)];
    this.saveStoredSubjectsForAdmin(next, this.adminId);
  }

  getAvailableChatSubjects(): string[] {
    return Array.from(
      new Set([
        ...this.suggestedChatSubjects.map((s: string) => this.normalizeChatSubject(s)),
        ...this.chatSubjects.map((s: string) => this.normalizeChatSubject(s))
      ])
    );
  }

  getUnreadCountForSubject(subject: string): number {
    return this.chatUnreadBySubject[this.normalizeChatSubject(subject)] ?? 0;
  }

  getHiddenChatMessageIds(): string[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    try { return JSON.parse(localStorage.getItem(`employe_hidden_chat_messages_${this.user?.id ?? 'me'}_${this.adminId ?? 'admin'}`) ?? '[]'); } catch { return []; }
  }

  saveHiddenChatMessageIds(ids: string[]): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem(`employe_hidden_chat_messages_${this.user?.id ?? 'me'}_${this.adminId ?? 'admin'}`, JSON.stringify(Array.from(new Set(ids))));
  }

  getHiddenChatSubjects(): string[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    try { return JSON.parse(localStorage.getItem(`employe_hidden_chat_subjects_${this.user?.id ?? 'me'}_${this.adminId ?? 'admin'}`) ?? '[]'); } catch { return []; }
  }

  saveHiddenChatSubjects(subjects: string[]): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem(`employe_hidden_chat_subjects_${this.user?.id ?? 'me'}_${this.adminId ?? 'admin'}`, JSON.stringify(Array.from(new Set(subjects.map((s: any) => this.normalizeChatSubject(s))))));
  }

  refreshChatSubjects(preferredSubject?: string) {
    this.chatSubjects = Array.from(
      new Set([
        ...this.getStoredSubjectsForAdmin(this.adminId),
        ...this.chatMessages.map((m: any) => this.normalizeChatSubject(m.sujet))
      ])
    );

    const preferred = preferredSubject ? this.normalizeChatSubject(preferredSubject) : '';
    if (preferred && !this.chatSubjects.includes(preferred)) {
      this.chatSubjects = [preferred, ...this.chatSubjects];
    }

    this.saveStoredSubjectsForAdmin(this.chatSubjects, this.adminId);

    if (this.selectedChatSubject && !this.chatSubjects.includes(this.selectedChatSubject)) {
      this.selectedChatSubject = this.chatSubjects[0] ?? '';
    }
  }

  deleteChatMessage(message: any) {
    const key = message?.destinataireMessageId;
    if (!key) return;
    this.openConfirmDialog(
      'Choisissez le type de suppression pour ce message.',
      () => this.messageService.deleteDestinataireMessage(key).subscribe({
        next: () => {
          this.chatMessages = this.chatMessages.filter((m: any) => m.destinataireMessageId !== key);
          this.refreshChatSubjects();
          this.cdr.detectChanges();
        }
      }),
      () => {
        this.saveHiddenChatMessageIds([...this.getHiddenChatMessageIds(), String(key)]);
        this.chatMessages = this.chatMessages.filter((m: any) => m.destinataireMessageId !== key);
        this.refreshChatSubjects();
        this.cdr.detectChanges();
      }
    );
  }

  deleteChatSubject(subject: string) {
    const sujet = this.normalizeChatSubject(subject);
    this.openConfirmDialog(
      `Choisissez le type de suppression pour le sujet "${sujet}".`,
      () => {
        const messages = this.chatMessages.filter((m: any) => this.normalizeChatSubject(m.sujet) === sujet);
        if (!messages.length) {
          this.chatSubjects = this.chatSubjects.filter((s: string) => this.normalizeChatSubject(s) !== sujet);
          this.saveStoredSubjectsForAdmin(this.chatSubjects, this.adminId);
          this.refreshChatSubjects();
          this.cdr.detectChanges();
          return;
        }

        forkJoin(messages.map((m: any) => this.messageService.deleteDestinataireMessage(m.destinataireMessageId))).subscribe({
          next: () => {
            const ids = new Set(messages.map((m: any) => m.destinataireMessageId));
            this.chatMessages = this.chatMessages.filter((m: any) => !ids.has(m.destinataireMessageId));
            this.chatSubjects = this.chatSubjects.filter((s: string) => this.normalizeChatSubject(s) !== sujet);
            this.saveStoredSubjectsForAdmin(this.chatSubjects, this.adminId);
            this.refreshChatSubjects();
            this.cdr.detectChanges();
          }
        });
      },
      () => {
        this.saveHiddenChatSubjects([...this.getHiddenChatSubjects(), sujet]);
        this.chatMessages = this.chatMessages.filter((m: any) => this.normalizeChatSubject(m.sujet) !== sujet);
        this.refreshChatSubjects();
        this.cdr.detectChanges();
      }
    );
  }

  openConfirmDialog(message: string, actionForAll: () => void, actionForMe: () => void) {
    this.confirmDialogMessage = message;
    this.confirmDialogActionForAll = actionForAll;
    this.confirmDialogActionForMe = actionForMe;
    this.confirmDialogOpen = true;
  }

  closeConfirmDialog() {
    this.confirmDialogOpen = false;
    this.confirmDialogMessage = '';
    this.confirmDialogActionForAll = null;
    this.confirmDialogActionForMe = null;
  }

  confirmDeleteForAll() {
    const action = this.confirmDialogActionForAll;
    this.closeConfirmDialog();
    action?.();
  }

  confirmDeleteForMe() {
    const action = this.confirmDialogActionForMe;
    this.closeConfirmDialog();
    action?.();
  }

  // ─── Activités du jour ────────────────────────────────────
  playIncomingMessageSound() {
    if (!isPlatformBrowser(this.platformId)) return;

    try {
      const AudioCtx =
        (window as any).AudioContext ||
        (window as any).webkitAudioContext;

      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, ctx.currentTime);
      oscillator.frequency.linearRampToValueAtTime(660, ctx.currentTime + 0.12);

      gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);

      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      oscillator.start(ctx.currentTime);
      oscillator.stop(ctx.currentTime + 0.18);
      oscillator.onended = () => ctx.close();
    } catch {
      // Ignore browser audio failures silently.
    }
  }

  getActivitesDuJour(): any[] {
    const activites: any[] = [];
    if (!this.currentJournee) return activites;

    activites.push({
      label: 'Pointage arrivée',
      heure: this.formatHeure(this.currentJournee.dateDebut),
      type : 'arrivee',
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
          type : 'pause'
        });
      });

    if (this.currentJournee.dateFin) {
      activites.push({
        label: 'Pointage sortie',
        heure: this.formatHeure(this.currentJournee.dateFin),
        type : 'sortie'
      });
    }

    activites.sort((a, b) => a.heure.localeCompare(b.heure));
    return activites;
  }

  calculerDureeMinutes(debut: string, fin: string): number {
    if (!debut || !fin) return 0;
    return Math.floor((new Date(fin).getTime() - new Date(debut).getTime()) / 1000 / 60);
  }

  getSessionDuree(): string {
    const debut = this.currentJournee?.dateDebut ?? this.currentJournee?.DateDebut;
    const fin   = this.currentJournee?.dateFin ?? this.currentJournee?.DateFin;
    if (!debut || !fin) return '--';

    const diffMs = new Date(fin).getTime() - new Date(debut).getTime();
    if (!Number.isFinite(diffMs) || diffMs <= 0) return '--';

    const totalMinutes = Math.floor(diffMs / 60000);
    const heures = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (heures === 0) return `${minutes}min`;
    if (minutes === 0) return `${heures}h`;
    return `${heures}h ${minutes}min`;
  }

  formatHeure(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  }

  // ─── Métriques ────────────────────────────────────────────
  calculerMetriques() {
    if (!this.employe?.id) return;
    const lundi  = this.getLundi();
    const finSem = new Date();

    this.JourneeService.getJourneesByEmployeAndPeriode(
      this.employe.id, lundi.toISOString(), finSem.toISOString()
    ).subscribe({
      next: (res: any) => {
        const journees  = res.data ?? [];
        const totalMin  = journees.reduce((acc: number, j: any) => {
          if (!j.dateDebut || !j.dateFin) return acc;
          return acc + Math.floor((new Date(j.dateFin).getTime() - new Date(j.dateDebut).getTime()) / 60000);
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
        const today = new Date(); today.setHours(0, 0, 0, 0);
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

  // ─── Agent ────────────────────────────────────────────────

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

  private afficherToastAgent(message: string, dureeMs: number = 4500) {
    this.logoutMessage = message;
    this.showLogoutToast = true;
    setTimeout(() => (this.showLogoutToast = false), dureeMs);
  }

  private verifierConnexionApresLancement(tentative: number = 0) {
    if (!this.employe?.id) {
      this.agentLancementEnCours = false;
      this.afficherToastAgent("Profil employe non charge. Reessayez dans quelques secondes.");
      return;
    }

    this.SocketService.pingAgent(this.employe.id).subscribe({
      next: (status: any) => {
        if (status?.connecte === true) {
          this.agentInstalle = true;
          this.agentConnecte = true;
          this.agentTelechargementDemande = false;
          this.agentDernierPing = new Date();
          this.agentLancementEnCours = false;
          localStorage.setItem('iowatch_agent_installe', 'true');
          this.mettreAJourEtatAgent();
          this.SocketService.ouvrirConsoleAgent(this.employe.id);
          this.cdr.detectChanges();
          return;
        }

        if (tentative < 6) {
          setTimeout(() => this.verifierConnexionApresLancement(tentative + 1), 1000);
          return;
        }

        this.agentLancementEnCours = false;
        this.mettreAJourEtatAgent();
        this.afficherToastAgent("L'agent ne repond pas. Ouvrez IOWatch Launcher puis relancez.");
        this.cdr.detectChanges();
      },
      error: () => {
        if (tentative < 6) {
          setTimeout(() => this.verifierConnexionApresLancement(tentative + 1), 1000);
          return;
        }
        this.agentLancementEnCours = false;
        this.mettreAJourEtatAgent();
        this.afficherToastAgent("Impossible de verifier la connexion de l'agent.");
        this.cdr.detectChanges();
      }
    });
  }

  private verifierFermetureApresDemande(tentative: number = 0, fermetureForcee: boolean = false) {
    if (!this.employe?.id) {
      this.agentFermetureEnCours = false;
      return;
    }

    this.SocketService.pingAgent(this.employe.id).subscribe({
      next: (status: any) => {
        if (status?.connecte !== true) {
          this.agentConnecte = false;
          this.agentSessionActif = false;
          this.agentDernierPing = null;
          this.agentFermetureEnCours = false;
          this.mettreAJourEtatAgent();
          this.cdr.detectChanges();
          return;
        }

        if (tentative < 4) {
          setTimeout(() => this.verifierFermetureApresDemande(tentative + 1, fermetureForcee), 900);
          return;
        }

        if (!fermetureForcee) {
          this.SocketService.arreterAgentViaLauncher().subscribe({
            next: () => setTimeout(() => this.verifierFermetureApresDemande(0, true), 800),
            error: () => {
              this.agentFermetureEnCours = false;
              this.afficherToastAgent("Fermeture impossible. Verifiez IOWatch Launcher.");
              this.cdr.detectChanges();
            }
          });
          return;
        }

        this.agentFermetureEnCours = false;
        this.afficherToastAgent("L'agent est encore connecte. Fermez-le manuellement.");
        this.cdr.detectChanges();
      },
      error: () => {
        if (tentative < 4) {
          setTimeout(() => this.verifierFermetureApresDemande(tentative + 1, fermetureForcee), 900);
          return;
        }
        this.agentFermetureEnCours = false;
        this.afficherToastAgent("Impossible de verifier la fermeture de l'agent.");
        this.cdr.detectChanges();
      }
    });
  }
  OuvrirAgent() {
    if (this.agentLancementEnCours || this.agentVerificationEnCours) return;
    if (!this.employe?.id) {
      this.afficherToastAgent("Profil employe en cours de chargement. Reessayez.");
      return;
    }
    if (this.agentConnecte) {
      this.SocketService.ouvrirConsoleAgent(this.employe.id);
      this.verifierAgentEnTempsReel();
      return;
    }

    this.agentLancementEnCours = true;
    this.SocketService.pingLauncher().subscribe({
      next: () => {
        this.SocketService.lancerAgentViaLauncher().subscribe({
          next: (response: any) => {
            const status = response?.status;
            if (status && status !== 'launched' && status !== 'already_running') {
              this.agentLancementEnCours = false;
              this.afficherToastAgent("Le launcher a refuse le lancement de l'agent.");
              this.cdr.detectChanges();
              return;
            }

            this.agentInstalle = true;
            this.agentTelechargementDemande = false;
            localStorage.setItem('iowatch_agent_installe', 'true');
            this.mettreAJourEtatAgent();
            this.verifierConnexionApresLancement();
          },
          error: () => {
            this.agentLancementEnCours = false;
            this.afficherToastAgent("Impossible de lancer l'agent. Verifiez IOWatch Launcher.");
            this.cdr.detectChanges();
          }
        });
      },
      error: () => {
        this.agentLancementEnCours = false;
        this.afficherToastAgent("Launcher introuvable. Lancez IOWatch Launcher puis reessayez.");
        this.cdr.detectChanges();
      }
    });
  }
  FermerAgent() {
    if (this.agentFermetureEnCours) return;
    if (!this.employe?.id) {
      this.afficherToastAgent("Profil employe en cours de chargement. Reessayez.");
      return;
    }
    if (!this.agentConnecte) {
      this.afficherToastAgent("L'agent est deja deconnecte.");
      return;
    }
    if (this.currentJournee && !this.currentJournee.dateFin && this.agentSessionActif) {
      this.afficherToastAgent("Impossible de fermer l'agent pendant une session active.");
      return;
    }

    this.agentFermetureEnCours = true;
    this.SocketService.fermerAgent(this.employe.id);
    setTimeout(() => this.verifierFermetureApresDemande(), 700);
  }
  private traiterStatutAgent(data: any) {
    const employeId = Number(data?.employeId ?? data?.employeeId ?? data?.employe?.id);
    if (this.employe?.id && employeId && employeId !== this.employe.id) return;

    const actif     = data?.actif === true || data?.actif === 'true';
    const journeeId = data?.journeeId ?? null;

    this.agentInstalle              = true;
    this.agentConnecte              = true;
    this.agentTelechargementDemande = false;

    if (this.currentJournee && !this.currentJournee.dateFin) {
      const currentId = this.getJourneeSocketId(this.currentJournee);
      if (journeeId != null && currentId != null) {
        this.agentSessionActif = actif && Number(journeeId) === Number(currentId);
      } else {
        this.agentSessionActif = actif;
      }
      if (this.agentSessionActif && currentId != null) {
        this.agentDemarrageJourneeId = Number(currentId);
      }
    } else {
      this.agentSessionActif = false;
      this.agentDemarrageJourneeId = null;
    }

    this.mettreAJourEtatAgent();
  }

  private mettreAJourEtatAgent() {
    if (this.agentInstalle && this.agentConnecte) {
      this.agentStatutMessage = 'Agent détecté et connecté. Vous pouvez pointer votre arrivée.';
    } else if (this.agentInstalle && !this.agentConnecte) {
      this.agentStatutMessage = "Agent installé mais non connecté à l'application.";
    } else if (this.agentTelechargementDemande) {
      this.agentStatutMessage = "Téléchargement lancé. Terminez l'installation puis connectez l'agent.";
    } else {
      this.agentStatutMessage = "Installez et lancez l'agent pour autoriser le pointage.";
    }
  }

  getPointageArriveeTitle(): string {
    if (this.isWeekend())                  return 'Désactivé le weekend';
    if (this.isEnConge())                  return 'Vous êtes en congé';
    if (!this.agentInstalle)               return "L'agent doit être installé avant le pointage";
    if (!this.agentConnecte)               return "L'agent doit être connecté à l'application avant le pointage";
    if (this.projetsAfectes.length === 0)  return 'Aucun projet actif - contactez votre administrateur';
    return 'Pointer votre arrivée';
  }

  getTauxClass(): string {
    if (this.tauxPonctualite === -1) return 'taux-neutral';
    if (this.tauxPonctualite >= 80)  return 'taux-green';
    if (this.tauxPonctualite >= 50)  return 'taux-yellow';
    return 'taux-red';
  }

  // ─── Projets affectés ─────────────────────────────────────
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
    const lundi  = this.getLundi();
    return lignes.filter((l: any) => new Date(l.createdAt) >= lundi).length;
  }

  isDepasse(dateStr: string): boolean {
    if (!dateStr) return false;
    const limite = new Date(dateStr);
    limite.setHours(23, 59, 59, 999);
    return limite < new Date();
  }

  getProjetsActifs():   any[] { return this.projetsAfectes.filter(p => !this.isDepasse(p.datelimite)); }
  getProjetsDepasses(): any[] { return this.projetsAfectes.filter(p =>  this.isDepasse(p.datelimite)); }

  formatDeadline(dateStr: string): string {
    if (!dateStr) return 'Aucune échéance';
    const d    = new Date(dateStr);
    const mois = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
    return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
  }

  getDernierRapport(projetId: number | string): any {
    const lignes = this.rapportsParProjet[projetId] ?? [];
    if (!lignes.length) return null;
    return [...lignes].sort((a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )[0];
  }

  getLundi(): Date {
    const d   = new Date();
    const day = d.getDay();
    d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
    d.setHours(0, 0, 0, 0);
    return d;
  }

  getProjetIcon(): string { return 'bi-folder'; }

  private getJourneeSocketId(journee: any): number | null {
    const id = Number(journee?.id);
    return Number.isFinite(id) ? id : null;
  }

  // ─── Pointage arrivée ─────────────────────────────────────
  isWeekend(): boolean {
    const jour = new Date().getDay();
    return jour === 0 || jour === 6;
  }

  isEnConge(): boolean {
    const conges = this.employe?.conges ?? [];
    if (!conges.length) return false;
    const now      = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return conges.some((conge: any) => {
      const debutStr = conge.dateDebut?.split('T')[0];
      const finStr   = conge.dateFin?.split('T')[0];
      return conge.statut?.trim() === 'Approuvé' && todayStr >= debutStr && todayStr <= finStr;
    });
  }

  private getBlocagePointageArrivee(): string | null {
    if (this.currentJournee && !this.currentJournee.dateFin) return 'Une session est déjà en cours';
    if (this.agentVerificationEnCours)   return "Vérification de l'agent en cours";
    if (this.isWeekend())                return 'Désactivé le weekend';
    if (this.isEnConge())                return 'Vous êtes en congé';
    if (!this.employe?.id)               return 'Chargement du profil employé en cours';
    if (!this.agentInstalle)             return "L'agent doit être installé avant le pointage";
    if (!this.agentConnecte)             return "L'agent doit être connecté à l'application avant le pointage";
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
    this.showLogoutToast = true;
    setTimeout(() => (this.showLogoutToast = false), 4000);
  }

  executerPointageArrivee() {
    const now    = new Date();
    const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 15);

    this.JourneeService.createJournee({
      dateDebut: now.toISOString(),
      Retard   : isLate,
      employe  : this.employe?.id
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
        this.soldePause        = res?.data ?? null;
        this.arriveToast       = true;
        this.agentSessionActif = false;
        setTimeout(() => (this.arriveToast = false), 2000);
        this.checkCurrentPointage(this.employe.id);
        this.agentDemarrageJourneeId = Number(this.currentJournee.id);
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
      setTimeout(() => (this.showLogoutToast = false), 4000);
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
          this.agentConnecte            = status?.connecte === true;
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
        this.agentConnecte            = false;
        this.agentSessionActif        = false;
        this.afficherToastPointageBloque();
      }
    });
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.currentJournee && !this.currentJournee.dateFin) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  // ─── Pointer sortie ───────────────────────────────────────
  pointerSortie() {
    if (!this.currentJournee) return;
    if (this.pauseEnCoursLoading) {
      this.logoutMessage = "Vérification de l'état de pause en cours. Patientez.";
      this.showLogoutToast = true;
      setTimeout(() => (this.showLogoutToast = false), 4000);
      return;
    }

    // On revérifie l'état réel de l'agent avant de bloquer la sortie.
    // Cela évite qu'un léger retard d'UI empêche le pointage de sortie
    // alors que l'agent est bien actif côté desktop.
    this.agentVerificationEnCours = true;
    this.SocketService.pingAgent(this.employe.id).subscribe({
      next: (status: any) => {
        this.ngZone.run(() => {
          this.agentVerificationEnCours = false;
          this.agentConnecte = status?.connecte === true;

          const actifEmploye = status?.actifEmploye === true;
          const statusJourneeId = status?.journeeId ?? null;
          const currentJourneeId = this.getJourneeSocketId(this.currentJournee);

          if (currentJourneeId != null && statusJourneeId != null) {
            this.agentSessionActif = actifEmploye && Number(statusJourneeId) === Number(currentJourneeId);
          } else {
            this.agentSessionActif = actifEmploye;
          }

          this.mettreAJourEtatAgent();

          if (!this.agentConnecte || !this.agentSessionActif) {
            this.afficherToastPointageBloque();
            this.cdr.detectChanges();
            return;
          }

          this.openRapportDialog();
          this.cdr.detectChanges();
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

  openRapportDialog() {
    this.projetsRapport      = [{ projetId: '', description: '', heures: 0 }];
    this.displayRapportModal = true;

    this.AffectationService.getAffectationsByEmp(this.employe.id).subscribe({
      next: (res: any) => {
        const today = new Date(); today.setHours(0, 0, 0, 0);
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
    this.projetsRapport      = [];
  }

  closeRapportDialogOnOverlay(event: any) {
    if (event.target.classList.contains('rapport-overlay')) this.closeRapportDialog();
  }

  addProjet()              { this.projetsRapport.push({ projetId: '', description: '', heures: 0 }); }
  removeProjet(index: number) { this.projetsRapport.splice(index, 1); }
  getTotalHeures(): number { return this.projetsRapport.reduce((total, p) => total + (p.heures || 0), 0); }

  submitRapportEtSortie() {
    if (this.sortieSoumissionEnCours) return;

    const invalid = this.projetsRapport.some(p => !p.projetId || !p.description || !p.heures);
    if (invalid) { alert('Veuillez remplir tous les champs pour chaque projet.'); return; }

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const projetDepasse = this.projetsRapport.some(p => {
      const projet = this.projetsDisponibles.find((d: any) => d.id == p.projetId);
      if (!projet?.datelimite) return false;
      return new Date(projet.datelimite) < today;
    });
    if (projetDepasse) { alert('❌ Un ou plusieurs projets sélectionnés ont une deadline dépassée.'); return; }
    if (!this.currentJournee) return;

    const journeeId = this.currentJournee.documentId || this.currentJournee.id;
    this.sortieSoumissionEnCours = true;

    this.rapportService.createRapport({
      journee    : journeeId,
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
      }),
      switchMap(() => this.JourneeService.updateJournee(journeeId, { dateFin: new Date().toISOString() })),
      switchMap(() => this.employeService.updateEmploye(this.employe.documentId, {
        nomComplet: this.employe.nomComplet, phone: this.employe.phone,
        poste: this.employe.poste, departement: this.employe.departement,
        localisation: this.employe.localisation, statut: 'Inactif'
      }))
    ).subscribe({
      next: () => {
        clearInterval(this.workInterval);
        if (this.currentJournee) {
          this.currentJournee = { ...this.currentJournee, dateFin: new Date().toISOString() };
        }
        this.soldePause        = null;
        this.workingTime       = '00:00:00';
        this.agentDemarrageJourneeId = null;
        this.agentSessionActif = false;
        this.sortieSoumissionEnCours = false;
        this.closeRapportDialog();
        this.calculerMetriques();
        this.sortirToast = true;
        setTimeout(() => (this.sortirToast = false), 2000);
        this.SocketService.arreterAgent(this.employe.id);
        const journeeIdForCleanup = this.currentJournee?.id ?? this.currentJournee?.documentId;
        if (journeeIdForCleanup) {
          this.SocketService.nettoyerPausesSortie(this.employe.id, Number(journeeIdForCleanup));
        }
      },
      error: (err) => {
        this.sortieSoumissionEnCours = false;
        console.error('❌ Erreur lors de la sortie:', err);
      }
    });
  }

  // ─── Pause ────────────────────────────────────────────────
  raisons = [
    { label: 'Toilettes',        emoji: '🚻', type: 'rapide'   },
    { label: 'Pause café',       emoji: '☕', type: 'rapide'   },
    { label: 'Pause déjeuner',   emoji: '🍽️', type: 'dejeuner' },
    { label: 'Pause prière',     emoji: '🤲', type: 'rapide'   },
    { label: 'Pause cigarette',  emoji: '🚬', type: 'rapide'   },
    { label: 'Autre raison',     emoji: '✏️', type: 'autre'    }
  ];

  getDureesDisponibles(): { label: string; minutes: number }[] {
    const type = this.getRaisonType();
    if (type === 'dejeuner') {
      return [
        { label: '30 minutes', minutes: 30 },
        { label: '45 minutes', minutes: 45 },
        { label: '1 heure',    minutes: 60 }
      ];
    }
    if (type === 'autre') {
      return [
        { label: '5 minutes',  minutes: 5  },
        { label: '10 minutes', minutes: 10 },
        { label: '15 minutes', minutes: 15 },
        { label: '30 minutes', minutes: 30 },
        { label: '45 minutes', minutes: 45 },
        { label: '1 heure',    minutes: 60 },
        { label: '1h 30min',   minutes: 90 },
        { label: '2 heures',   minutes: 120},
        { label: '3 heures',   minutes: 180}
      ];
    }
    return [
      { label: '5 minutes',  minutes: 5  },
      { label: '10 minutes', minutes: 10 },
      { label: '15 minutes', minutes: 15 },
      { label: '30 minutes', minutes: 30 }
    ];
  }

  selectRaison(raison: string) {
    this.raisonPause = raison;
    this.dureePause  = 0;
    if (raison !== 'Autre raison') this.autreRaisonTexte = '';
  }

  openPauseDialog() {
    if (!this.currentJournee) {
      this.logoutMessage = 'Vous devez pointer votre arrivée avant de demander une pause.';
      this.showLogoutToast = true;
      setTimeout(() => (this.showLogoutToast = false), 3500);
      return;
    }
    if (this.pauseEnCoursLoading) {
      this.logoutMessage = 'Vérification en cours. Patientez quelques secondes.';
      this.showLogoutToast = true;
      setTimeout(() => (this.showLogoutToast = false), 3500);
      return;
    }
    if (this.pauseEnCours?.statut === 'Approuvé') {
      this.logoutMessage = "Une pause est déjà en cours. Terminez-la avant d'en démarrer une nouvelle.";
      this.showLogoutToast = true;
      setTimeout(() => (this.showLogoutToast = false), 3500);
      return;
    }
    if (!this.agentConnecte) { this.afficherToastPointageBloque(); return; }
    if (!this.agentSessionActif) {
      this.afficherToastPointageBloque();
      this.verifierAgentEnTempsReel();
    }
    this.raisonPause      = '';
    this.dureePause       = 0;
    this.autreRaisonTexte = '';
    this.displayPauseModal = true;
  }

  closePauseDialog() {
    this.displayPauseModal = false;
    this.raisonPause       = '';
    this.dureePause        = 0;
    this.autreRaisonTexte  = '';
  }

  closePauseDialogOnOverlay(event: any) {
    if (event.target.classList.contains('pause-overlay')) this.closePauseDialog();
  }

  selectDuree(duree: number) { this.dureePause = duree; }

  getRaisonType(): string {
    return this.raisons.find(r => r.label === this.raisonPause)?.type || '';
  }

  getSoldeDisponible(): number {
    if (!this.soldePause) return 0;
    const type = this.getRaisonType();
    if (type === 'rapide')   return this.soldePause.pauseRapide ?? 0;
    if (type === 'dejeuner') return this.soldePause.PauseDejeuner ?? 0;
    return 0;
  }

  isSoldeInsuffisant(): boolean {
    const type = this.getRaisonType();
    if (type === 'autre') return false;
    return this.getSoldeDisponible() <= 0;
  }

  envoyerDemandePause() {
    const type         = this.getRaisonType();
    const raisonFinale = type === 'autre' ? this.autreRaisonTexte.trim() : this.raisonPause;

    if (!raisonFinale || !this.dureePause) { alert('Veuillez choisir une raison et une durée.'); return; }
    if (!this.agentConnecte || !this.agentSessionActif) { this.afficherToastPointageBloque(); return; }
    if (type !== 'autre' && this.isSoldeInsuffisant()) { alert('Solde de pauses insuffisant.'); return; }
    if (this.pauseEnCours?.statut === 'Approuvé') {
      alert("Une pause est déjà en cours. Terminez-la avant d'en démarrer une nouvelle.");
      return;
    }

    const now          = new Date();
    const dateFin      = new Date(now.getTime() + this.dureePause * 60 * 1000);
    const needsApproval = type === 'autre';

    this.PauseService.createPause({
      DateDebut: now.toISOString(),
      dateFin  : dateFin.toISOString(),
      raison   : raisonFinale,
      statut   : needsApproval ? 'En attente' : 'Approuvé',
      retard   : false,
      journee  : this.currentJournee.id
    }).subscribe({
      next: (res: any) => {
        this.pauseEnCours  = res.data;
        this.pauseEnRetard = false;

        if (needsApproval) {
          this.SocketService.emitNotification('nouvelle_demande_pause', {
            employeNom: this.employe.nomComplet,
            employeId : this.employe.id,
            typePause : raisonFinale,
            duree     : this.dureePause,
            heure     : now.toLocaleTimeString()
          });
          this.pauseDemandeToast = true;
          setTimeout(() => (this.pauseDemandeToast = false), 3500);
        } else {
          this.employeService.updateEmploye(this.employe.documentId, {
            nomComplet: this.employe.nomComplet, phone: this.employe.phone,
            poste: this.employe.poste, departement: this.employe.departement,
            localisation: this.employe.localisation, statut: 'En pause'
          }).subscribe({
            next : () => { this.employe.statut = 'En pause'; },
            error: (err) => console.error('❌ Erreur statut En pause:', err)
          });
          this.decrementerSolde(type);
          this.startPauseTimer(dateFin);
          this.checkCurrentPointage(this.employe.id);
          this.SocketService.emitNotification('pause_rapide_debut', {
            employeId : this.employe.id,
            employeNom: this.employe.nomComplet,
            raison    : raisonFinale,
            dateFin   : dateFin.toISOString(),
            heure     : now.toLocaleTimeString()
          });
          this.SocketService.emitNotification('pause_debut', {
            employeId: this.employe.id,
            raison   : raisonFinale,
            heure    : now.toLocaleTimeString()
          });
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
    if (type === 'rapide')   payload = { pauseRapide: (this.soldePause.pauseRapide ?? 1) - 1 };
    if (type === 'dejeuner') payload = { PauseDejeuner: (this.soldePause.PauseDejeuner ?? 1) - 1 };

    this.PauseService.updateSolde(soldeId, payload).subscribe({
      next: () => {
        if (type === 'rapide')   this.soldePause.pauseRapide--;
        if (type === 'dejeuner') this.soldePause.PauseDejeuner--;
      },
      error: (err) => console.error('❌ Erreur mise à jour solde :', err)
    });
  }

  terminerPause() {
    if (!this.pauseEnCours) return;
    if (!this.agentConnecte) {
      this.logoutMessage = "Impossible de terminer la pause : l'agent n'est pas connecté.";
      this.showLogoutToast = true;
      setTimeout(() => (this.showLogoutToast = false), 4000);
      return;
    }

    const id             = this.pauseEnCours.documentId || this.pauseEnCours.id;
    const now            = new Date();
    const datefinPrevue  = new Date(this.pauseEnCours.dateFin);
    const retard         = now > datefinPrevue;
    const dureeRetard    = retard ? Math.floor((now.getTime() - datefinPrevue.getTime()) / 60000) : 0;

    this.PauseService.updatePause(id, {
      dateFin    : now.toISOString(),
      statut     : 'Terminé',
      retard,
      dureeRetard
    }).subscribe({
      next: () => {
        this.pauseEnCours  = null;
        this.pauseEnRetard = false;
        if (this.retardInterval) { clearInterval(this.retardInterval); this.retardInterval = null; }
        this.retardDuree  = 0;
        this.pauseRestant = '00:00';

        this.checkCurrentPointage(this.employe.id);

        this.SocketService.emitNotification('pause_fin', {
          employeId: this.employe.id,
          heure    : new Date().toLocaleTimeString()
        });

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
