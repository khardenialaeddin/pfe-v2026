import { Router } from '@angular/router';
import { ChangeDetectorRef, Component, Inject, NgZone, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, Subject, Subscription } from 'rxjs';
import { MessageService } from '../../Services2/message';
import { EmployeService } from '../../Services/employe';
import { SocketService } from '../../Services2/socket-service';
import { Pause } from '../../Services2/pause';
import { CongesService } from '../../Services/conges';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { Alertes } from '../../Services2/alertes';

@Component({
  selector: 'app-notifications',
  imports: [CommonModule, FormsModule, RouterModule, CustomNotification],
  templateUrl: './notifications.html',
  styleUrl: './notifications.css',
})
export class Notifications implements OnInit, OnDestroy {

  user: any = {};

  // ─── Sidebar & Settings ───────────────────────────────────────────────────
  settings        : any     = null;
  isReady         : boolean = false;
  sidebarCollapsed: boolean = false;
  isDarkMode      : boolean = false;

  // ─── Données ──────────────────────────────────────────────────────────────
  messages       : any[] = [];
  employes       : any[] = [];
  alertes        : any[] = [];
  alertesNonLues : any[] = [];
  adminUser      : any   = null;

  // ─── Filtres ──────────────────────────────────────────────────────────────
  filtreActif    : 'tous' | 'messages' | 'alertes' = 'tous';
  recherche      : string = '';

  // ─── Stats ────────────────────────────────────────────────────────────────
  totalEnvoyes   : number = 0;
  alertesActives : number = 0;
  tauxLecture    : number = 0;

  // ─── Modal nouvelle notification ─────────────────────────────────────────
  displayModal   : boolean = false;
  selectedEmploye: string  = '';
  sujetMsg       : string  = '';
  contenuMsg     : string  = '';
  prioriteMsg    : string  = 'normale';
  envoyerATous   : boolean = false;
  envoiEnCours   : boolean = false;

  // ─── Toast ────────────────────────────────────────────────────────────────
  toastVisible   : boolean = false;
  toastMessage   : string  = '';
  toastType      : 'success' | 'error' = 'success';

  // ─── Chat admin ───────────────────────────────────────────────────────────
  chatOpen       : boolean = false;
  chatEmployeId  : number | null = null;
  chatEmployeNom : string = '';
  chatMessages   : any[] = [];
  chatSubjects   : string[] = [];
  selectedChatSubject: string = '';
  chatNewMessage : string = '';
  chatLoading    : boolean = false;
  chatSending    : boolean = false;
  confirmDialogOpen: boolean = false;
  confirmDialogMessage: string = '';
  private confirmDialogActionForAll: (() => void) | null = null;
  private confirmDialogActionForMe: (() => void) | null = null;

  // ─── Badges ───────────────────────────────────────────────────────────────
  demandesCongesEnAttente : number = 0;
  demandesPausesEnAttente : number = 0;
  toutesLesPauses         : any[] = [];
  pausesEnAttente         : any[] = [];

  // ─── Interne ──────────────────────────────────────────────────────────────
selectedPeriode: 'tous' | 'aujourd_hui' | 'semaine' | 'mois' = 'tous';
  loading         : boolean = false;

  private titleInterval : any;
  private alertSub!     : Subscription;
  private subscriptions : Subscription[] = [];
  private _destroy$     = new Subject<void>();

  @ViewChild('notif') notification!: CustomNotification;

  constructor(
    private AlerteService  : Alertes,
    private router         : Router,
    @Inject(PLATFORM_ID) private platformId: Object,
    private messageService : MessageService,
    private employeService : EmployeService,
    private socketService  : SocketService,
    private ngZone         : NgZone,
    private cdr            : ChangeDetectorRef,
    private PauseService   : Pause,
    private CongeService   : CongesService,
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  // ─── Navigation ───────────────────────────────────────────────────────────
  ToEmployee()    { this.router.navigate(['/admin/employes']);     }
  toSurveillance(){ this.router.navigate(['/admin/surveillance']); }
  ToConges()      { this.router.navigate(['/admin/conges']);       }
  toPauses()      { this.router.navigate(['/admin/pauses']);       }
  toProjets()     { this.router.navigate(['/admin/projets']);      }
  ToDashbord()    { this.router.navigate(['/admin/dashboard']);    }
  toSettings()    { this.router.navigate(['/admin/settings']);     }

  toggleSidebar(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed;
  }

  toggleTheme(): void {
    this.isDarkMode = !this.isDarkMode;
    this.saveThemePreference();
  }

  private loadThemePreference(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.isDarkMode = localStorage.getItem('admin_theme') === 'dark';
  }

  private saveThemePreference(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem('admin_theme', this.isDarkMode ? 'dark' : 'light');
  }

  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

  // ─── ngOnInit ─────────────────────────────────────────────────────────────
  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadThemePreference();

    const userData = localStorage.getItem('user');
    this.user = userData ? JSON.parse(userData) : null;
    if (!this.user) { this.router.navigate(['/login']); return; }

    this.isReady = true;

    this.chargerEmployes();

    // ── Nouvelles alertes ────────────────────────────────────────────────────
    this.alertSub = this.socketService.onNouvelleAlerte().subscribe((data) => {
      this.ngZone.run(() => {
        this.playNotificationSound();
        const titre = data.type === 'inactivite_souris' ? 'Inactivité Détectée' : 'Alerte Similarité';
        this.notification?.show(titre, `L'employé ${data.employeNom} : ${data.message}`);
        this.chargerAlertes();
        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(this.alertSub);

    // ── Nettoyage pauses au pointage sortie ──────────────────────────────────
    const subNettoyage = this.socketService.onNettoyagePauses().subscribe((data) => {
      this.ngZone.run(() => {
        const idSortie  = data.employeId;
        const journeeId = data.journeeId;
        const appartientEmploye = (pause: any) =>
          (journeeId ? pause.journee?.id === journeeId : false) ||
          Number(pause.journee?.employe?.id) === Number(idSortie) ||
          pause.journee?.employe?.documentId === idSortie;

        this.pausesEnAttente         = this.pausesEnAttente.filter(p => !appartientEmploye(p));
        this.toutesLesPauses         = this.toutesLesPauses.filter(p => !appartientEmploye(p));
        this.demandesPausesEnAttente = this.pausesEnAttente.length;
        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subNettoyage);

    // ── Nouvelles demandes de congé ──────────────────────────────────────────
    const subConge = this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
      this.ngZone.run(() => {
        this.playNotificationSound();
        this.flashTitle('Nouvelle demande de congé !');
        this.notification?.show('Nouvelle demande Congé !', `L'employé ${data.employeNom} a envoyé une demande.`);
        this.demandesCongesEnAttente++;
        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subConge);

    // ── Nouveaux messages ────────────────────────────────────────────────────
    const subMessage = this.socketService.listenToNotifications('nouvelle_message').subscribe((data: any) => {
      this.ngZone.run(() => {
        const senderName = data?.employeNom ?? data?.expediteurNom ?? 'Employé';
        this.playNotificationSound();
        this.flashTitle(`Nouveau message de ${senderName}`);
        this.notification?.show('Nouveau Message reçu', `De ${senderName} : "${data.sujet}"`);
        this.chargerMessages();

        // ── Chat temps réel ──────────────────────────────────────────────────
        if (
          this.chatOpen &&
          this.chatEmployeId !== null &&
          Number(data?.expediteurId) === Number(this.chatEmployeId)
        ) {
          this.chatMessages.push({
            sujet    : data.sujet ?? 'Chat',
            contenu  : data.contenu ?? '',
            sent     : false,
            estLu    : false,
            createdAt: new Date().toISOString(),
            id       : data.destinataireMessageId ?? null
          });
          this.chatSubjects = Array.from(new Set([...(this.chatSubjects ?? []), data.sujet ?? 'Chat']));
          if (!this.selectedChatSubject) this.selectedChatSubject = data.sujet ?? 'Chat';
          if (data.destinataireMessageId) {
            this.messageService.setLu(data.destinataireMessageId).subscribe();
          }
          this.scrollChatToBottom();
        }

        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subMessage);

    // ── Nouvelles demandes de pause ──────────────────────────────────────────
    const subPause = this.socketService.listenToNotifications('nouvelle_demande_pause').subscribe((data) => {
      this.ngZone.run(() => {
        this.playNotificationSound();
        this.flashTitle('Nouvelle demande de pause !');
        this.notification?.show(
          'Nouvelle demande de pause !',
          `${data.employeNom} demande une pause de ${data.duree} min — "${data.typePause}"`
        );
        this.demandesPausesEnAttente++;
        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subPause);

    this.chargerMessages();
    this.chargerAlertes();
    this.chargerDemandesEnAttente();
    this.chargerDemandesPausesEnAttente();
  }

  ngOnDestroy(): void {
    this._destroy$.next();
    this._destroy$.complete();
    if (this.titleInterval) clearInterval(this.titleInterval);
    this.subscriptions.forEach(s => s.unsubscribe());
    this.subscriptions = [];
  }

  // ─── Charger employés ─────────────────────────────────────────────────────
 chargerEmployes(): void {
  this.employeService.GetAll().subscribe({
    next: (res: any) => {
      this.employes = res.data ?? [];
      console.log('✅ Premier employé:', JSON.stringify(this.employes[0], null, 2));
    },
    error: (err) => console.error('❌ Employes:', err)
  });
}

  getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ').map((n: any) => n[0]).join('').toUpperCase();
  }

  // ─── Charger messages ─────────────────────────────────────────────────────
  chargerMessages(): void {
    if (!this.user?.id) return;
    this.loading = true;
    this.messageService.getMessagesByDestinataire(this.user.id).subscribe({
      next: (res: any) => {
        this.messages = res.data ?? [];
        this._calculerStats();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('❌ Erreur Messages:', err);
        this.loading = false;
      }
    });
  }

  // ─── Charger alertes ──────────────────────────────────────────────────────
  chargerAlertes(): void {
    this.AlerteService.getAlertesNonLues().subscribe({
      next: (data: any) => { this.alertesNonLues = data ?? []; this.cdr.detectChanges(); },
      error: (err) => console.error('❌ Erreur Alertes:', err)
    });
    this.AlerteService.getAlertes().subscribe({
      next: (data: any) => {
        this.alertes = data ?? [];
        this._calculerStats();
        this.cdr.detectChanges();
      },
      error: (err) => console.error('❌ Erreur Alertes:', err)
    });
  }

  // ─── Son & titre ──────────────────────────────────────────────────────────
  private flashTitle(message: string) {
    const original = document.title;
    let toggle = false;
    if (this.titleInterval) clearInterval(this.titleInterval);
    this.titleInterval = setInterval(() => {
      document.title = toggle ? `🔔 ${message}` : original;
      toggle = !toggle;
    }, 1000);
    setTimeout(() => { clearInterval(this.titleInterval); document.title = original; }, 10000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { clearInterval(this.titleInterval); document.title = original; }
    }, { once: true });
  }

  private playNotificationSound() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const tone = (freq: number, delay: number, vol: number, dur: number, type = 'sine') => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = type as OscillatorType;
        osc.frequency.value = freq;
        const t0 = ctx.currentTime + delay;
        const t1 = t0 + dur;
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t1);
        osc.start(t0); osc.stop(t1);
      };
      tone(523, 0, 0.12, 0.4);
      tone(659, 0.05, 0.10, 0.35);
      tone(784, 0.10, 0.08, 0.3);
    } catch (e) { console.warn('Son non disponible', e); }
  }

  // ─── Congés ───────────────────────────────────────────────────────────────
  chargerDemandesEnAttente() {
    this.CongeService.getConges().subscribe({
      next: (res: any) => {
        this.demandesCongesEnAttente = (res.data ?? []).filter(
          (c: any) => c.statut?.trim() === 'En attente'
        ).length;
      },
      error: (err) => console.error('❌ Erreur compteur congés:', err)
    });
  }

  // ─── Pauses ───────────────────────────────────────────────────────────────
  chargerDemandesPausesEnAttente() {
    const raisonsPredefinies = ['toilettes', 'pause café', 'pause déjeuner', 'pause prière', 'pause cigarette'];
    this.PauseService.getPauses().subscribe({
      next: (res: any) => {
        const toutes = res.data ?? [];
        this.toutesLesPauses = toutes;
        this.pausesEnAttente = toutes.filter((p: any) => {
          const raison = p.raison?.toLowerCase() ?? '';
          return !raisonsPredefinies.includes(raison) && p.statut === 'En attente';
        });
        this.demandesPausesEnAttente = this.pausesEnAttente.length;
      },
      error: (err) => console.error('❌ Pauses:', err)
    });
  }

  getPauseEnAttenteCount(): number { return this.demandesPausesEnAttente; }

  // ─── Stats ────────────────────────────────────────────────────────────────
  private _calculerStats(): void {
    const today = new Date().toISOString().split('T')[0];
    this.totalEnvoyes   = this.messages.filter(m => m.message?.dateEnvoi?.startsWith(today)).length;
    this.alertesActives = this.alertes.filter(a => !(a?.Lu)).length;
    const total = this.messages.length;
    const lus   = this.messages.filter(m => m.estLu).length;
    this.tauxLecture = total > 0 ? Math.round((lus / total) * 100) : 0;
  }

  // ─── Marquer lu ───────────────────────────────────────────────────────────
  marquerLu(item: any): void {
    if (item.type === 'alerte') {
      if (item.estLu) return;
      this.AlerteService.setLu(item.documentId ?? item.id).subscribe({
        next: () => {
          const alerteRaw = this.alertes.find(a => Number(a.id) === Number(item.id));
          if (alerteRaw) alerteRaw.Lu = true;
          item.estLu = true;
          this._calculerStats(); this.cdr.detectChanges();
        },
        error: (err) => console.error('❌ Marquer alerte lue:', err)
      });
      return;
    }
    if (item.estLu) return;
    this.messageService.setLu(item.documentId ?? item.id).subscribe({
      next: () => {
        item.estLu = true;
        const msgRaw = this.messages.find(m => Number(m.id) === Number(item.id));
        if (msgRaw) msgRaw.estLu = true;
        this._calculerStats(); this.cdr.detectChanges();
      },
      error: (err) => console.error('❌ Marquer lu:', err)
    });
  }

  marquerTousLus(): void {
    this.messages.filter(m => !m.estLu).forEach(m => {
      this.messageService.setLu(m.documentId ?? m.id).subscribe({
        next: () => { m.estLu = true; this._calculerStats(); this.cdr.detectChanges(); },
        error: (err) => console.error('❌ Marquer message lu:', err)
      });
    });
    this.alertes.filter(a => !(a?.Lu ?? a?.estLu)).forEach(a => {
      this.AlerteService.setLu(a.documentId ?? a.id).subscribe({
        next: () => { a.Lu = true; this._calculerStats(); this.cdr.detectChanges(); },
        error: (err) => console.error('❌ Marquer alerte lue:', err)
      });
    });
  }

  // ─── Modal envoi notification ─────────────────────────────────────────────
  ouvrirModal(): void {
    this.selectedEmploye = '';
    this.sujetMsg        = '';
    this.contenuMsg      = '';
    this.prioriteMsg     = 'normale';
    this.envoyerATous    = false;
    this.displayModal    = true;
  }

  fermerModal(): void { this.displayModal = false; }
  fermerModalOverlay(e: any): void { if (e.target.classList.contains('modal-overlay')) this.fermerModal(); }

envoyerNotification(): void {
  if (!this.sujetMsg.trim() || !this.contenuMsg.trim()) {
    this._afficherToast('Sujet et message requis.', 'error'); return;
  }
  if (!this.envoyerATous && !this.selectedEmploye) {
    this._afficherToast('Sélectionnez un destinataire.', 'error'); return;
  }
  if (this.envoiEnCours) return;
  this.envoiEnCours = true;

  const destinataires: any[] = this.envoyerATous
    ? this.employes
    : this.employes.filter(e => String(e.id) === String(this.selectedEmploye));

  if (!destinataires.length) {
    this._afficherToast('Aucun destinataire trouvé.', 'error');
    this.envoiEnCours = false; return;
  }

  const payload = {
    sujet     : this.sujetMsg,
    contenu   : this.contenuMsg,
    priorite  : this.prioriteMsg,
    dateEnvoi : new Date().toISOString(),
    expediteur: this.user?.id  // ✅ l'admin connecté comme expéditeur
  };

  this.messageService.createMessage(payload).subscribe({
    next: (res: any) => {
      const messageId  = res.data.id;
      const documentId = res.data.documentId;
      let count = 0;

      destinataires.forEach(emp => {
        // ✅ CORRECTION PRINCIPALE : utiliser compte.id et non emp.id
        const userId = emp.compte?.id;

        if (!userId) {
          console.error('❌ Employé sans compte:', emp);
          count++;
          if (count === destinataires.length) this.envoiEnCours = false;
          return;
        }

        this.messageService.createDestinataireMessage({
          estLu       : false,
          message     : messageId,
          destinataire: userId  // ✅ ID du compte utilisateur
        }).subscribe({
          next: (dmRes: any) => {
            this.socketService.emitNotification('nouvelle_message', {
              destinataireId: userId,
              expediteurId  : this.user?.id,
              messageId,
              documentId,
              destinataireMessageId: dmRes.data?.documentId ?? dmRes.data?.id,
              sujet        : this.sujetMsg,
              contenu      : this.contenuMsg,
              priorite     : this.prioriteMsg,
              dateEnvoi    : new Date().toISOString(),
              employeNom   : this.user?.username
            });
            count++;
            if (count === destinataires.length) {
              this.envoiEnCours = false;
              this.fermerModal();
              this._afficherToast(
                this.envoyerATous
                  ? `✅ Notification envoyée à ${count} employé(s)`
                  : '✅ Notification envoyée',
                'success'
              );
              this.chargerMessages(); // ✅ Rafraîchir la liste
            }
          },
          error: () => {
            count++;
            if (count === destinataires.length) this.envoiEnCours = false;
          }
        });
      });
    },
    error: (err) => {
      console.error('❌ Envoi:', err);
      this.envoiEnCours = false;
      this._afficherToast("Erreur lors de l'envoi.", 'error');
    }
  });
}

  // ─── Toast ────────────────────────────────────────────────────────────────
  private _afficherToast(msg: string, type: 'success' | 'error'): void {
    this.toastMessage = msg;
    this.toastType    = type;
    this.toastVisible = true;
    setTimeout(() => { this.toastVisible = false; }, 3500);
  }

  // ─── Filtres & période ────────────────────────────────────────────────────
  setPeriode(p: 'tous' | 'aujourd_hui' | 'semaine' | 'mois'): void { this.selectedPeriode = p; }
  setFiltre(f: 'tous' | 'messages' | 'alertes'): void { this.filtreActif = f; }

  private _estDansPeriode(dateStr: string): boolean {
    if (this.selectedPeriode === 'tous') return true;
    const date = new Date(dateStr);
    const now  = new Date();
    if (this.selectedPeriode === 'aujourd_hui') return date.toDateString() === now.toDateString();
    if (this.selectedPeriode === 'semaine') {
      const lundi = new Date(now);
      const jour  = now.getDay() === 0 ? 6 : now.getDay() - 1;
      lundi.setDate(now.getDate() - jour);
      lundi.setHours(0, 0, 0, 0);
      return date >= lundi;
    }
    if (this.selectedPeriode === 'mois') {
      return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    }
    return true;
  }
private transformMessages(data: any[]): any[] {
  return data.map(d => ({
    id        : d.id,
    documentId: d.documentId,
    type      : 'message',
    estLu     : d.estLu,
    sujet     : d.message?.sujet    ?? '(sans sujet)',
    contenu   : d.message?.contenu  ?? '',
    priorite  : d.message?.priorite ?? 'normale',
    dateEnvoi : d.message?.dateEnvoi ?? d.createdAt,
    dateTri   : new Date(d.message?.dateEnvoi ?? d.createdAt).getTime(),
    expediteur: d.message?.expediteur,
    employeNom: d.message?.expediteur?.nomComplet
             ?? d.message?.expediteur?.username
             ?? d.message?.expediteur?.email
             ?? d.destinataire?.nomComplet
             ?? d.destinataire?.username 
             ?? d.destinataire?.email 
             ?? 'Employé inconnu'
  }));
}

  private transformAlertes(data: any[]): any[] {
    return data.map(a => ({
      id        : a.id,
      documentId: a.documentId,
      type      : 'alerte',
      estLu     : a?.Lu ?? false,
      employeNom:
        a?.journee?.employe?.nomComplet ??
        a?.journee?.employe?.username   ??
        a?.journee?.employe?.email      ??
        (a?.journee?.id ? `Employé #${a.journee.id}` : 'Employé inconnu'),
      message   : a?.message ?? '',
      alerteType: a.type,
      dateEnvoi : a.timestamp,
      dateTri   : new Date(a.timestamp).getTime()
    }));
  }

  getItemsFiltres(): any[] {
    let items: any[] = [];
    if (this.filtreActif === 'tous' || this.filtreActif === 'messages')
      items = [...items, ...this.transformMessages(this.messages)];
    if (this.filtreActif === 'tous' || this.filtreActif === 'alertes')
      items = [...items, ...this.transformAlertes(this.alertes)];
    items = items.filter(i => this._estDansPeriode(i.dateEnvoi));
    items.sort((a, b) => b.dateTri - a.dateTri);
    const q = this.recherche?.trim().toLowerCase();
    if (q) {
      items = items.filter(i =>
        i.sujet?.toLowerCase().includes(q)   ||
        i.contenu?.toLowerCase().includes(q) ||
        i.message?.toLowerCase().includes(q) ||
        i.employeNom?.toLowerCase().includes(q)
      );
    }
    return items;
  }

  getItemsGroupesParEmploye(): { employeNom: string; items: any[] }[] {
    const items = this.getItemsFiltres();
    const groupes = new Map<string, any[]>();

    items.forEach((item: any) => {
      const key =
        item.type === 'message'
          ? (item.employeNom ?? this.getNomEmploye(item?.expediteur))
          : (item.employeNom ?? 'Système');

      if (!groupes.has(key)) groupes.set(key, []);
      groupes.get(key)!.push(item);
    });

    return Array.from(groupes.entries()).map(([employeNom, groupedItems]) => ({
      employeNom,
      items: groupedItems,
    }));
  }

  getGroupUnreadCount(items: any[]): number {
    return (items ?? []).filter((item: any) => item?.type === 'message' && !item?.estLu).length;
  }

  getNonLusCount(): number {
    return this.messages.filter(m => !m.estLu).length
         + this.alertes.filter(a => !(a?.Lu ?? a?.estLu)).length;
  }

  getMessagesNonLusCount(): number {
    return this.messages.filter(m => !m.estLu).length;
  }

  getAlertesNonLuesCount(): number {
    return this.alertes.filter(a => !(a?.Lu ?? a?.estLu)).length;
  }

  // ─── Utilitaires affichage ────────────────────────────────────────────────
  formatDate(dateStr: string): string {
    if (!dateStr) return '--';
    const d    = new Date(dateStr);
    const now  = new Date();
    const diff = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (diff < 1)    return "À l'instant";
    if (diff < 60)   return `Il y a ${diff} min`;
    if (diff < 1440) return `Il y a ${Math.floor(diff / 60)}h`;
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }

  getPrioriteClass(p: string): string {
    if (p === 'haute') return 'badge-haute';
    if (p === 'basse') return 'badge-basse';
    return 'badge-normale';
  }

  getAlerteIcon(type: string): string {
    if (type === 'inactivite_souris') return 'bi-mouse2';
    if (type === 'similarite_elevee') return 'bi-display';
    return 'bi-shield-exclamation';
  }

  getAlerteLabel(type: string): string {
    if (type === 'inactivite_souris') return 'Inactivité souris';
    if (type === 'similarite_elevee') return 'Écran inactif';
    return 'Alerte système';
  }

  displayEmployeName(item: any): string {
    const emp = item?.expediteur ?? item?.journee?.employe ?? null;
    const directName = emp?.nomComplet ?? `${emp?.prenom ?? ''} ${emp?.nom ?? ''}`.trim();
    if (directName) return directName;

    const linkedEmploye = this.employes.find((e: any) =>
      e?.compte?.id === emp?.id ||
      e?.compte?.documentId === emp?.documentId ||
      e?.compte?.username === emp?.username ||
      e?.compte?.email === emp?.email
    );

    if (linkedEmploye?.nomComplet) return linkedEmploye.nomComplet;
    return 'Employe';
  }

  getNomEmploye(emp: any): string {
    if (!emp) return 'Employé inconnu';
    const nomComplet = emp.nomComplet ?? `${emp.prenom ?? ''} ${emp.nom ?? ''}`.trim();
    return nomComplet || 'EmployÃ© inconnu';
  }

  // ─── Chat admin ───────────────────────────────────────────────────────────
  ouvrirChat(item: any): void {
  if (item.type !== 'message') return;

  const msgBrut = this.messages.find(
    m => m.id === item.id || m.documentId === item.documentId
  );

  // ✅ L'expéditeur est dans message.expediteur, pas dans destinataire
  const emp = msgBrut?.message?.expediteur ?? null;

  if (!emp?.id) {
    console.error('❌ Impossible de trouver l\'employé:', msgBrut);
    return;
  }

  this.chatEmployeId  = emp.id;
  this.chatEmployeNom = emp.nomComplet ?? emp.username ?? emp.email ?? 'Employé';
  this.chatOpen       = true;
  this.selectedChatSubject = item?.sujet ?? '';
  this.chargerConversationChat();
}

  fermerChat(): void {
    this.chatOpen       = false;
    this.chatMessages   = [];
    this.chatSubjects   = [];
    this.chatEmployeId  = null;
    this.chatEmployeNom = '';
    this.selectedChatSubject = '';
  }

  chargerConversationChat(): void {
  if (!this.chatEmployeId || !this.user?.id) return;
  this.chatLoading = true;

  // Les deux sens de la conversation
  const sent$ = this.messageService.getConversation(this.user.id, this.chatEmployeId);
  const recv$ = this.messageService.getConversation(this.chatEmployeId, this.user.id);

  forkJoin([sent$, recv$]).subscribe({
    next: ([sentRes, recvRes]: any) => {
      const sent = (sentRes.data ?? []).map((dm: any) => ({
        sujet    : this.normalizeChatSubject(dm.message?.sujet),
        contenu  : dm.message?.contenu ?? '',
        sent     : true,
        estLu    : dm.estLu ?? false,
        createdAt: dm.createdAt,
        id       : dm.documentId ?? dm.id
      }));

      const recv = (recvRes.data ?? []).map((dm: any) => ({
        sujet    : this.normalizeChatSubject(dm.message?.sujet),
        contenu  : dm.message?.contenu ?? '',
        sent     : false,
        estLu    : dm.estLu ?? false,
        createdAt: dm.createdAt,
        id       : dm.documentId ?? dm.id
      }));

      // Marquer les reçus comme lus
      (recvRes.data ?? []).filter((dm: any) => !dm.estLu).forEach((dm: any) => {
        this.messageService.setLu(dm.documentId ?? dm.id).subscribe();
      });

      // ✅ Ajouter aussi les messages déjà chargés dans this.messages
      // qui viennent de cet employé (destinataire = chatEmployeId)
      const msgsExistants = this.messages
        .filter(m => Number(m.destinataire?.id) === Number(this.chatEmployeId))
        .map(m => ({
          sujet    : this.normalizeChatSubject(m.message?.sujet),
          contenu  : m.message?.contenu ?? '',
          sent     : false,
          estLu    : m.estLu ?? false,
          createdAt: m.createdAt,
          id       : m.documentId ?? m.id
        }));

      // Fusionner sans doublons
      const tousRecv = [...recv, ...msgsExistants];
      const ids = new Set<string>();
      const recvUniques = tousRecv.filter(m => {
        if (ids.has(m.id)) return false;
        ids.add(m.id);
        return true;
      });

      this.chatMessages = [...sent, ...recvUniques].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      const hiddenIds = new Set(this.getHiddenMessageIds());
      const hiddenSubjects = new Set(this.getHiddenSubjects().map((s: string) => this.normalizeChatSubject(s)));
      this.chatMessages = this.chatMessages.filter((m: any) =>
        !hiddenIds.has(String(m.id)) && !hiddenSubjects.has(this.normalizeChatSubject(m.sujet))
      );
      this.refreshChatSubjects();
      if (!this.selectedChatSubject && this.chatSubjects.length) {
        this.selectedChatSubject = this.chatSubjects[0];
      }

      this.chatLoading = false;
      this.scrollChatToBottom();
      this.cdr.detectChanges();
    },
    error: () => { this.chatLoading = false; }
  });
}

  // APRÈS — remplacez par ceci
// APRÈS — remplacez par ceci
envoyerChatMessage(): void {
  const contenu = this.chatNewMessage.trim();
  if (!contenu || this.chatSending || !this.chatEmployeId) return;
  this.chatSending    = true;
  this.chatNewMessage = ''; // ✅ vider immédiatement

  const sujetActif = this.normalizeChatSubject(this.selectedChatSubject);

  const payload = {
    sujet    : sujetActif,
    contenu,
    priorite : 'normale',
    dateEnvoi: new Date().toISOString(),
    expediteur: this.user?.id
  };

  this.messageService.createMessage(payload).subscribe({
    next: (res: any) => {
      const createdId = res.data.id;
      this.messageService.createDestinataireMessage({
        estLu       : false,
        message     : createdId,
        destinataire: this.chatEmployeId
      }).subscribe({
        next: (dmRes: any) => {
          // ✅ Push direct dans la conversation
            this.chatMessages.push({
              sujet    : sujetActif,
              contenu,
              sent     : true,
              estLu    : false,
              createdAt: new Date().toISOString(),
              id       : dmRes.data?.documentId ?? dmRes.data?.id
            });
          this.refreshChatSubjects(sujetActif);
          if (!this.selectedChatSubject) this.selectedChatSubject = sujetActif;
          this.socketService.emitNotification('nouvelle_message', {
            expediteurId         : this.user?.id,
            destinataireId       : this.chatEmployeId,
            destinataireMessageId: dmRes.data?.documentId ?? dmRes.data?.id,
            contenu,
            sujet                : sujetActif,
            employeNom           : this.chatEmployeNom,
            expediteurNom        : this.user?.username
          });
          this.chatSending = false;
          this.scrollChatToBottom();
          this.cdr.detectChanges();
        },
        error: () => {
          this.chatSending    = false;
          this.chatNewMessage = contenu; // ✅ remettre si erreur
        }
      });
    },
    error: () => {
      this.chatSending    = false;
      this.chatNewMessage = contenu; // ✅ remettre si erreur
    }
  });
}

  onChatKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.envoyerChatMessage();
    }
  }

  scrollChatToBottom(): void {
    setTimeout(() => {
      document.getElementById('admin-chat-end')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  formatChatTime(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
  }

  shouldShowChatDate(index: number): boolean {
    const messages = this.getFilteredChatMessages();
    if (index === 0) return true;
    if (!messages[index] || !messages[index - 1]) return false;

    return new Date(messages[index].createdAt).toDateString() !==
           new Date(messages[index - 1].createdAt).toDateString();
  }

  selectChatSubject(subject: string): void {
    this.selectedChatSubject = this.normalizeChatSubject(subject);
    this.scrollChatToBottom();
  }

  getFilteredChatMessages(): any[] {
    if (!this.selectedChatSubject) return this.chatMessages;
    return this.chatMessages.filter((m: any) => this.normalizeChatSubject(m.sujet) === this.selectedChatSubject);
  }

  private getHiddenMessageIds(): string[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    try { return JSON.parse(localStorage.getItem(`admin_hidden_chat_messages_${this.user?.id ?? 'me'}`) ?? '[]'); } catch { return []; }
  }

  private saveHiddenMessageIds(ids: string[]): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem(`admin_hidden_chat_messages_${this.user?.id ?? 'me'}`, JSON.stringify(Array.from(new Set(ids))));
  }

  private getHiddenSubjects(): string[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    try { return JSON.parse(localStorage.getItem(`admin_hidden_chat_subjects_${this.user?.id ?? 'me'}_${this.chatEmployeId ?? 'emp'}`) ?? '[]'); } catch { return []; }
  }

  private saveHiddenSubjects(subjects: string[]): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem(`admin_hidden_chat_subjects_${this.user?.id ?? 'me'}_${this.chatEmployeId ?? 'emp'}`, JSON.stringify(Array.from(new Set(subjects))));
  }

  normalizeChatSubject(subject?: string): string {
    const value = `${subject ?? ''}`.trim();
    return value && value.toLowerCase() !== 'chat' ? value : 'Sans sujet';
  }

  refreshChatSubjects(preferredSubject?: string): void {
    this.chatSubjects = Array.from(
      new Set(this.chatMessages.map((m: any) => this.normalizeChatSubject(m.sujet)))
    );

    const preferred = preferredSubject ? this.normalizeChatSubject(preferredSubject) : '';
    if (preferred && !this.chatSubjects.includes(preferred)) {
      this.chatSubjects = [preferred, ...this.chatSubjects];
    }

    if (this.selectedChatSubject && !this.chatSubjects.includes(this.selectedChatSubject)) {
      this.selectedChatSubject = this.chatSubjects[0] ?? '';
    }
  }

  supprimerChatMessage(message: any): void {
    const key = message?.id;
    if (!key) return;
    this.ouvrirConfirmation(
      'Choisissez le type de suppression pour ce message.',
      () => this.messageService.deleteDestinataireMessage(key).subscribe({
        next: () => {
          this.chatMessages = this.chatMessages.filter((m: any) => m.id !== key);
          this.messages = this.messages.filter((m: any) => (m.documentId ?? m.id) !== key);
          this.refreshChatSubjects();
          this.cdr.detectChanges();
        }
      }),
      () => {
        this.saveHiddenMessageIds([...this.getHiddenMessageIds(), String(key)]);
        this.chatMessages = this.chatMessages.filter((m: any) => m.id !== key);
        this.refreshChatSubjects();
        this.cdr.detectChanges();
      }
    );
  }

  supprimerSujetChat(subject: string): void {
    const sujet = this.normalizeChatSubject(subject);
    const messages = this.chatMessages.filter((m: any) => this.normalizeChatSubject(m.sujet) === sujet);
    if (!messages.length) return;
    this.ouvrirConfirmation(
      `Choisissez le type de suppression pour le sujet "${sujet}".`,
      () => forkJoin(messages.map((m: any) => this.messageService.deleteDestinataireMessage(m.id))).subscribe({
        next: () => {
          const ids = new Set(messages.map((m: any) => m.id));
          this.chatMessages = this.chatMessages.filter((m: any) => !ids.has(m.id));
          this.messages = this.messages.filter((m: any) => !ids.has(m.documentId ?? m.id));
          this.refreshChatSubjects();
          this.cdr.detectChanges();
        }
      }),
      () => {
        this.saveHiddenSubjects([...this.getHiddenSubjects(), sujet]);
        this.chatMessages = this.chatMessages.filter((m: any) => this.normalizeChatSubject(m.sujet) !== sujet);
        this.refreshChatSubjects();
        this.cdr.detectChanges();
      }
    );
  }

  ouvrirConfirmation(message: string, actionForAll: () => void, actionForMe: () => void): void {
    this.confirmDialogMessage = message;
    this.confirmDialogActionForAll = actionForAll;
    this.confirmDialogActionForMe = actionForMe;
    this.confirmDialogOpen = true;
  }

  fermerConfirmation(): void {
    this.confirmDialogOpen = false;
    this.confirmDialogMessage = '';
    this.confirmDialogActionForAll = null;
    this.confirmDialogActionForMe = null;
  }

  confirmerSuppressionPourTous(): void {
    const action = this.confirmDialogActionForAll;
    this.fermerConfirmation();
    action?.();
  }

  confirmerSuppressionPourMoi(): void {
    const action = this.confirmDialogActionForMe;
    this.fermerConfirmation();
    action?.();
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

  supprimerMessage(item: any): void {
    if (item?.type !== 'message') return;
    const key = item.documentId ?? item.id;
    if (!key) return;

    this.messageService.deleteDestinataireMessage(key).subscribe({
      next: () => {
        this.messages = this.messages.filter((m: any) =>
          (m.documentId ?? m.id) !== key && m.id !== item.id
        );
        this.chatMessages = this.chatMessages.filter((m: any) => m.id !== key);
        this._afficherToast('Message supprimé.', 'success');
        this.cdr.detectChanges();
      },
      error: () => this._afficherToast('Suppression impossible.', 'error')
    });
  }

  bloquerEmploye(item: any): void {
    if (item?.type !== 'message') return;
    const userId = item?.expediteur?.id;
    if (!userId) {
      this._afficherToast('Employé introuvable.', 'error');
      return;
    }

    this.employeService.updateUser(userId, { blocked: true }).subscribe({
      next: () => {
        this._afficherToast('Employé bloqué.', 'success');
        if (item?.expediteur) item.expediteur.blocked = true;
        this.cdr.detectChanges();
      },
      error: () => this._afficherToast('Blocage impossible.', 'error')
    });
  }
}
