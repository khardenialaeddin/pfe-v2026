import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Settings } from '../../settings';
import { ActivatedRoute, Router } from '@angular/router';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { SocketService } from '../../Services2/socket-service';
import { CongesService } from '../../Services/conges';
import { Pause } from '../../Services2/pause';
import { MessageService } from '../../Services2/message';
import { Alertes } from '../../Services2/alertes';
import { NgZone, ChangeDetectorRef } from '@angular/core';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, CustomNotification],
  templateUrl: './settings.html',
  styleUrl: './settings.css'
})
export class SettingsComponent implements OnInit, OnDestroy {

  activeTab: string = 'general';

  user: any = {};

  // ── Général ──────────────────────────────────────────────
  company_name: string  = '';
  company_email: string = '';
  company_phone: any    = '';

  // ── Pauses ───────────────────────────────────────────────
  soldepauserapide: number   = 0;
  soldepausedejeuner: number = 0;

   // ── notifications ───────────────────────────────────────────────
  notifPause: boolean = true;
  notifConge: boolean = true;
  NotifAlerte: boolean = true;
  notifMessages: boolean = true;

  saving: boolean = false;
  saved:  boolean = false;
  aucuneModification: boolean = false;
  initialValues: any = {};

  // ─── Sidebar ─────────────────────────────────────────────
  sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;

  // ─── Badges ──────────────────────────────────────────────
  demandesCongesEnAttente:  number = 0;
  demandesPausesEnAttente:  number = 0;
  messagesNonLuesCount:     number = 0;
  alertesNonLuesCount:      number = 0;

  messages:  any[] = [];
  alertes:   any[] = [];
  toutesLesPauses: any[] = [];
  pausesEnAttente: any[] = [];

  // ─── Subscriptions ───────────────────────────────────────
  private alertSub!: Subscription;
  private subscriptions: Subscription[] = [];
  private titleInterval: any;

  @ViewChild('notif') notification!: CustomNotification;

  constructor(
    private settingsService: Settings,
    private socketService: SocketService,
    private CongeService: CongesService,
    private PauseService: Pause,
    private messageService: MessageService,
    private AlerteService: Alertes,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private route: ActivatedRoute,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  // ─── Navigation ──────────────────────────────────────────
  ToEmployee()      { this.router.navigate(['/admin/employes']);      }
  toSurveillance()  { this.router.navigate(['/admin/surveillance']);  }
  ToConges()        { this.router.navigate(['/admin/conges']);        }
  toPauses()        { this.router.navigate(['/admin/pauses']);        }
  toDashbord()      { this.router.navigate(['/admin/dashboard']);     }
  toNotifications() { this.router.navigate(['/admin/notifications']); }
  toSettings()      { this.router.navigate(['/admin/settings']);      }
  toProjets()       { this.router.navigate(['/admin/projets']);       }

  // ─── Logout ──────────────────────────────────────────────
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }



  // ─── Sidebar ─────────────────────────────────────────────
  getSidebarState(): boolean {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    }
    return false;
  }

  toggleSidebar() {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    localStorage.setItem('sidebar_collapsed', String(this.sidebarCollapsed));
  }

  // ─── Initiales ───────────────────────────────────────────
  getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ').map((n: any) => n[0]).join('').toUpperCase();
  }

  // ─── Total notifications badge ───────────────────────────
  get totalNotifications(): number {
    return this.alertesNonLuesCount + this.messagesNonLuesCount;
  }

  getPauseEnAttenteCount(): number {
    return this.demandesPausesEnAttente;
  }

  // ─── ngOnInit ────────────────────────────────────────────
  ngOnInit() {
    this.isReady = true;

    // Charger les settings
    this.settingsService.getSettings().subscribe({
          next: (res: any) => {
        const data = Array.isArray(res?.data) ? res.data[0] : (res?.data ?? res);
        
         this.company_name       = data.company_name       ?? '';
  this.company_email      = data.company_email      ?? '';
  this.company_phone      = data.company_phone      ?? '';
  this.soldepauserapide   = data.soldepauserapide   ?? 2;
  this.soldepausedejeuner = data.soldepausedejeuner ?? 1;
  this.notifPause         = data.notifPause         ?? true;
  this.notifConge         = data.notifConge         ?? true;
  this.NotifAlerte        = data.NotifAlerte        ?? true;
  this.notifMessages      = data.notifMessages      ?? true;

  this.initialValues = {
    company_name      : this.company_name,
    company_email     : this.company_email,
    company_phone     : this.company_phone,
    soldepauserapide  : this.soldepauserapide,
    soldepausedejeuner: this.soldepausedejeuner,
    notifPause        : this.notifPause,
    notifConge        : this.notifConge,
    NotifAlerte       : this.NotifAlerte,
    notifMessages     : this.notifMessages,
  };

        this.cdr.detectChanges();
      },
      error: (err) => console.error('❌ Erreur chargement settings:', err)
    });

    // ── Socket : nouvelles alertes ────────────────────────
    this.alertSub = this.socketService.onNouvelleAlerte().subscribe((data) => {
      this.ngZone.run(() => {
        if (this.NotifAlerte) {
        this.playNotificationSound();
        const titre = data.type === 'inactivite_souris' ? 'Inactivité Détectée' : 'Alerte Similarité';
        if (this.notification) {
          this.notification.show(titre, `L'employé ${data.employeNom} : ${data.message}`);
        }
        }
        this.cdr.detectChanges();
      });
    });

    // ── Socket : nouvelle demande congé ───────────────────
    this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
      this.ngZone.run(() => {
        if (!this.notifPause){
        this.playNotificationSound();
        this.flashTitle('Nouvelle demande de congé !');
        if (this.notification) {
          this.notification.show('Nouvelle demande Congé !', `L'employé ${data.employeNom} a envoyé une demande.`);
        }
      }  
        this.cdr.detectChanges();
      this.demandesCongesEnAttente++;
      });
    });

    // ── Socket : nouvelle demande pause ───────────────────
    this.socketService.listenToNotifications('nouvelle_demande_pause').subscribe((data) => {
      this.ngZone.run(() => {
        if (!this.notifPause) {
        this.playNotificationSound();
        this.flashTitle('Nouvelle demande de pause !');
        if (this.notification) {
          this.notification.show(
            'Nouvelle demande de pause !',
            `${data.employeNom} demande une pause de ${data.duree} min — "${data.typePause}"`
          );
        }
        }
        this.cdr.detectChanges();
      this.demandesPausesEnAttente++;
      });
    });

    // ─── Réception des nouveaux messages (Chat/Contact) ─────────────────────────
    const subMessage = this.socketService.listenToNotifications('nouvelle_message').subscribe((data) => {
      this.ngZone.run(() => {
        if(this.notifMessages) {
        this.playNotificationSound();
        this.flashTitle(`Nouveau message de ${data.employeNom}`);

        if (this.notification) {
          this.notification.show(
            'Nouveau Message reçu',
            `De ${data.employeNom} : "${data.sujet}"`
          );
        }
      }
        this.messagesNonLuesCount++;

        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subMessage);

    // ── Socket : nettoyage pauses sortie ──────────────────
    const subNettoyage = this.socketService.onNettoyagePauses().subscribe((data) => {
      this.ngZone.run(() => {
        const idSortie  = data.employeId;
        const journeeId = data.journeeId;
        const appartientEmploye = (pause: any) =>
          (journeeId ? pause.journee?.id === journeeId : false) ||
          Number(pause.journee?.employe?.id) === Number(idSortie) ||
          pause.journee?.employe?.documentId === idSortie;
        this.pausesEnAttente  = this.pausesEnAttente.filter(p  => !appartientEmploye(p));
        this.toutesLesPauses  = this.toutesLesPauses.filter(p  => !appartientEmploye(p));
        this.demandesPausesEnAttente = this.pausesEnAttente.length;
        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subNettoyage);

    // ── Charger les données initiales ─────────────────────
    this.chargerDemandesEnAttente();
    this.chargerDemandesPausesEnAttente();
    this.chargerNotifications();
  }

  ngOnDestroy() {
    if (this.alertSub) this.alertSub.unsubscribe();
    this.subscriptions.forEach(s => s.unsubscribe());
    if (this.titleInterval) clearInterval(this.titleInterval);
  }

  // ─── Chargement badges ───────────────────────────────────
  chargerDemandesEnAttente() {
    this.CongeService.getConges().subscribe({
      next: (res: any) => {
        this.demandesCongesEnAttente = (res.data ?? []).filter(
          (c: any) => c.statut === 'En attente'
        ).length;
      },
      error: (err) => console.error('❌ Erreur compteur congés:', err)
    });
  }

  chargerDemandesPausesEnAttente() {
    const raisonsPredefinies = ['toilettes', 'pause café', 'pause déjeuner', 'pause prière', 'pause cigarette'];
    this.PauseService.getPauses().subscribe({
      next: (res: any) => {
        const toutes = res.data ?? [];
        this.toutesLesPauses  = toutes;
        this.pausesEnAttente  = toutes.filter((p: any) => {
          const raison = p.raison?.toLowerCase() ?? '';
          return !raisonsPredefinies.includes(raison) && p.statut === 'En attente';
        });
        this.demandesPausesEnAttente = this.pausesEnAttente.length;
      },
      error: (err) => console.error('❌ Pauses:', err)
    });
  }

  chargerNotifications() {
    if (!this.user?.id) return;
    this.messageService.getMessagesByDestinataire(this.user.id).subscribe({
      next: (res: any) => {
        this.messages = res.data ?? [];
        this.messagesNonLuesCount = this.messages.filter((m: any) => !m.estLu).length;
        this.cdr.detectChanges();
      }
    });
    this.AlerteService.getAlertesNonLues().subscribe({
      next: (data: any) => {
        this.alertesNonLuesCount = data?.length ?? 0;
        this.cdr.detectChanges();
      }
    });
  }

  // ─── Sons & Flash titre ──────────────────────────────────
  private flashTitle(message: string) {
    const original = document.title;
    let toggle = false;
    if (this.titleInterval) clearInterval(this.titleInterval);
    this.titleInterval = setInterval(() => {
      document.title = toggle ? `🔔 ${message}` : original;
      toggle = !toggle;
    }, 1000);
    setTimeout(() => {
      clearInterval(this.titleInterval);
      document.title = original;
    }, 10000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        clearInterval(this.titleInterval);
        document.title = original;
      }
    }, { once: true });
  }

  private playNotificationSound() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const tone = (freq: number, delay: number, vol: number, dur: number) => {
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = freq;
        const t0 = ctx.currentTime + delay;
        const t1 = t0 + dur;
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t1);
        osc.start(t0);
        osc.stop(t1);
      };
      tone(523, 0, 0.12, 0.4);
      tone(659, 0.05, 0.10, 0.35);
      tone(784, 0.10, 0.08, 0.3);
    } catch (e) {}
  }

  // ─── Enregistrer settings ────────────────────────────────
 
  enregistrer() {

     const inchange =
    this.company_name       === this.initialValues.company_name       &&
    this.company_email      === this.initialValues.company_email      &&
    this.company_phone      === this.initialValues.company_phone      &&
    this.soldepauserapide   === this.initialValues.soldepauserapide   &&
    this.soldepausedejeuner === this.initialValues.soldepausedejeuner &&
    this.notifPause         === this.initialValues.notifPause         &&
    this.notifConge         === this.initialValues.notifConge         &&
    this.NotifAlerte        === this.initialValues.NotifAlerte        &&
    this.notifMessages      === this.initialValues.notifMessages;

  if (inchange) {
    this.aucuneModification = true;
    setTimeout(() => this.aucuneModification = false, 3000);
    return;
  }

  this.saving = true;

  // Récupérer d'abord le documentId
  this.settingsService.getSettings().subscribe({
    next: (res: any) => {
      const data = Array.isArray(res?.data) ? res.data[0] : res?.data;
      const documentId = data?.documentId;

      const payload = {
        company_name      : this.company_name,
        company_email     : this.company_email,
        company_phone     : this.company_phone,
        soldepauserapide  : this.soldepauserapide,
        soldepausedejeuner: this.soldepausedejeuner,
        notifPause        : this.notifPause,
        notifConge        : this.notifConge,
        NotifAlerte       : this.NotifAlerte,
        notifMessages     : this.notifMessages
      };

      this.settingsService.updateSettings(documentId, payload).subscribe({
        next: () => {
          this.saving = false;
          this.saved  = true;
           this.initialValues = {
          company_name      : this.company_name,
          company_email     : this.company_email,
          company_phone     : this.company_phone,
          soldepauserapide  : this.soldepauserapide,
          soldepausedejeuner: this.soldepausedejeuner,
          notifPause        : this.notifPause,
          notifConge        : this.notifConge,
          NotifAlerte       : this.NotifAlerte,
          notifMessages     : this.notifMessages,
        };
          setTimeout(() => this.saved = false, 3000);
        },
        error: (err) => {
          this.saving = false;
          console.error('❌ Erreur sauvegarde:', err);
        }
      });
    }
  });
}


}