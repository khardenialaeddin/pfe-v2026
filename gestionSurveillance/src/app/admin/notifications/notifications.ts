
import { Router } from '@angular/router';
import { ChangeDetectorRef, Component, Inject, NgZone, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Subject, Subscription } from 'rxjs';
import { MessageService } from '../../Services2/message';
import { EmployeService } from '../../Services/employe';
import { SocketService } from '../../Services2/socket-service';
import { Pause } from '../../Services2/pause';
import { CongesService } from '../../Services/conges';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { Alertes } from '../../Services2/alertes';
import { Settings } from '../../settings';
 

@Component({
  selector: 'app-notifications',
  imports: [CommonModule, FormsModule, RouterModule, CustomNotification],
  templateUrl: './notifications.html',
  styleUrl: './notifications.css',
})
export class Notifications {

  user: any = {};
 
  // ─── Données ──────────────────────────────────────────────────────────────
  messages       : any[] = [];
  employes       : any[] = [];
  alertes        : any[] = [];
  alertesNonLues : any[] = [];
  adminUser      : any   = null;
 
  // ─── Settings ─────────────────────────────────────────────────────────────
  settings: any = {
    notifPause   : true,
    notifConge   : true,
    NotifAlerte  : true,
    notifMessages: true
  };
 
  // ─── Filtres ──────────────────────────────────────────────────────────────
  filtreActif   : 'tous' | 'messages' | 'alertes' = 'tous';
  recherche     : string = '';
  selectedPeriode: 'tous' | 'aujourd_hui' | 'semaine' | 'mois' = 'aujourd_hui';
  loading       : boolean = false;
 
  // ─── Stats ────────────────────────────────────────────────────────────────
  totalEnvoyes  : number = 0;
  alertesActives: number = 0;
  tauxLecture   : number = 0;
 
  // ─── Modal nouvelle notification ──────────────────────────────────────────
  displayModal   : boolean = false;
  selectedEmploye: string  = '';
  sujetMsg       : string  = '';
  contenuMsg     : string  = '';
  prioriteMsg    : string  = 'normale';
  envoyerATous   : boolean = false;
  envoiEnCours   : boolean = false;
 
  // ─── Toast ────────────────────────────────────────────────────────────────
  toastVisible: boolean = false;
  toastMessage: string  = '';
  toastType   : 'success' | 'error' = 'success';
 
  // ─── Badges sidebar ───────────────────────────────────────────────────────
  demandesCongesEnAttente : number = 0;
  demandesPausesEnAttente : number = 0;
  alertesNonLuesCount     : number = 0;
  messagesNonLuesCount    : number = 0;
 
  toutesLesPauses: any[] = [];
  pausesEnAttente: any[] = [];
 
  // ─── Sidebar ──────────────────────────────────────────────────────────────
  sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;
 
  private titleInterval: any;
  private subscriptions: Subscription[] = [];
 

  constructor( private settingsService: Settings,
    private AlerteService:Alertes,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object,
    private messageService : MessageService,
    private employeService : EmployeService,
    private socketService  : SocketService,
    private ngZone         : NgZone,
    private cdr            : ChangeDetectorRef,
    private PauseService:Pause,
    private CongeService:CongesService,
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
 
 toSurveillance(){ this.router.navigate(['/admin/surveillance']);}

  ToConges(){this.router.navigate(['/admin/conges']);}

  toPauses(){this.router.navigate(['/admin/pauses']);}

  toProjets(){this.router.navigate(['/admin/projets']);}

 ToDashbord(){this.router.navigate(['/admin/dashboard']);}
   toSettings()     {  this.router.navigate(['/admin/settings']);     }


   //log out 
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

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


 // ─── Initialisation ───────────────────────────────────────────────────────
    @ViewChild('notif') notification!: CustomNotification
 // ─── ngOnInit ─────────────────────────────────────────────────────────────
  ngOnInit(): void {
    this.isReady = true;
    if (!isPlatformBrowser(this.platformId)) return;
 
    const userData = localStorage.getItem('user');
    this.user = userData ? JSON.parse(userData) : null;
    if (!this.user) { this.router.navigate(['/login']); return; }
 
    // ✅ Settings EN PREMIER → puis listeners
    this.settingsService.getSettings().subscribe({
      next: (res: any) => {
        const data = Array.isArray(res?.data) ? res.data[0] : (res?.data ?? res);
        this.settings = data || this.settings;
        this.cdr.detectChanges();
        this._enregistrerSocketListeners();
      },
      error: () => this._enregistrerSocketListeners()
    });
 
    // Chargement des données
    this.chargerEmployes();
    this.chargerMessages();
    this.chargerAlertes();
    this.chargerDemandesEnAttente();
    this.chargerDemandesPausesEnAttente();
  }
 
  ngOnDestroy(): void {
    this.subscriptions.forEach(s => s.unsubscribe());
    if (this.titleInterval) clearInterval(this.titleInterval);
  }

   // ─── Socket listeners ─────────────────────────────────────────────────────
  private _enregistrerSocketListeners() {
 
    // ── Alertes surveillance ────────────────────────────
    this.subscriptions.push(
      this.socketService.onNouvelleAlerte().subscribe((data) => {
        this.ngZone.run(() => {
          this.alertesNonLuesCount++;
          if (this.settings?.NotifAlerte !== false) {
            this.playNotificationSound();
            const titre = data.type === 'inactivite_souris'
              ? 'Inactivité Détectée' : 'Alerte Similarité';
            this.notification?.show(titre, `L'employé ${data.employeNom} : ${data.message}`);
          }
          this.chargerAlertes();
          this.cdr.detectChanges();
        });
      })
    );
 
    // ── Nettoyage pauses à la sortie ────────────────────
    this.subscriptions.push(
      this.socketService.onNettoyagePauses().subscribe((data) => {
        this.ngZone.run(() => {
          const idSortie  = data.employeId;
          const journeeId = data.journeeId;
          const appartientEmploye = (pause: any) =>
            (journeeId ? pause.journee?.id === journeeId : false) ||
            Number(pause.journee?.employe?.id) === Number(idSortie) ||
            pause.journee?.employe?.documentId === idSortie;
          this.pausesEnAttente = this.pausesEnAttente.filter(p => !appartientEmploye(p));
          this.toutesLesPauses = this.toutesLesPauses.filter(p => !appartientEmploye(p));
          this.demandesPausesEnAttente = this.pausesEnAttente.length;
          this.cdr.detectChanges();
        });
      })
    );
 
    // ── Nouvelle demande de congé ───────────────────────
    this.subscriptions.push(
      this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
        this.ngZone.run(() => {
          this.demandesCongesEnAttente++;
          if (this.settings?.notifConge !== false) {
            this.playNotificationSound();
            this.flashTitle('Nouvelle demande de congé !');
            this.notification?.show(
              'Nouvelle demande Congé !',
              `L'employé ${data.employeNom} a envoyé une demande.`
            );
          }
          this.cdr.detectChanges();
        });
      })
    );
 
    // ── Nouveaux messages ───────────────────────────────
    this.subscriptions.push(
      this.socketService.listenToNotifications('nouvelle_message').subscribe((data) => {
        this.ngZone.run(() => {
          this.messagesNonLuesCount++;
          if (this.settings?.notifMessages !== false) {
            this.playNotificationSound();
            this.flashTitle(`Nouveau message de ${data.employeNom}`);
            this.notification?.show(
              'Nouveau Message reçu',
              `De ${data.employeNom} : "${data.sujet}"`
            );
          }
          this.chargerMessages();
          this.cdr.detectChanges();
        });
      })
    );
 
    // ── Nouvelle demande de pause ───────────────────────
    this.subscriptions.push(
      this.socketService.listenToNotifications('nouvelle_demande_pause').subscribe((data) => {
        this.ngZone.run(() => {
          this.demandesPausesEnAttente++;
          if (this.settings?.notifPause !== false) {
            this.playNotificationSound();
            this.flashTitle('Nouvelle demande de pause !');
            this.notification?.show(
              'Nouvelle demande de pause !',
              `${data.employeNom} demande une pause de ${data.duree} min — "${data.typePause}"`
            );
          }
          this.cdr.detectChanges();
        });
      })
    );
  }
 
  // ─── Charger la liste des employés ────────────────────────────────────────
  chargerEmployes(): void {
    this.employeService.getAll().subscribe({
      next: (res: any) => { this.employes = res.data ?? []; },
      error: (err) => console.error('❌ Employes:', err)
    });
  }
 
  getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ')
      .map((n: any) => n[0])
      .join('')
      .toUpperCase();
  }
  
 // ─── Charger tous les messages (Destinataire = Admin) ──────────────────────
chargerMessages(): void {
  if (!this.user?.id) return;
  this.loading = true;

  this.messageService.getMessagesByDestinataire(this.user.id).subscribe({
    next: (res: any) => {
      this.messages = res.data ?? [];
      this._calculerStats();
      this.loading = false;        // ✅ était manquant
      this.cdr.detectChanges();
    },
    error: (err) => {
      console.error('❌ Erreur Messages:', err);
      this.loading = false;        // ✅ était "= true" → loader infini
    }
  });
}

// ─── Charger toutes les alertes ───────────────────────────────────────────
chargerAlertes(): void {

  this.AlerteService.getAlertesNonLues().subscribe({
    next: (data: any) => {
      this.alertesNonLues = data ?? [];
      
      this.cdr.detectChanges();
    },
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


  // ____________________ song et titre  ______________________________________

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
    const ctx = new (window.AudioContext
      || (window as any).webkitAudioContext)();

    const tone = (freq: number, delay: number, vol: number, dur: number, type = 'sine') => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = type as OscillatorType;
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + delay;
      const t1 = t0 + dur;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t1);
      osc.start(t0);
      osc.stop(t1);
    };

    // ✅ iOS mail — accord délicat Do-Mi-Sol
    tone(523, 0,    0.12, 0.4);
    tone(659, 0.05, 0.10, 0.35);
    tone(784, 0.10, 0.08, 0.3);

  } catch (e) {
    console.warn('Son non disponible', e);
  }
}

// __________________ conges _____________________________

  chargerDemandesEnAttente() {
  this.CongeService.getConges().subscribe({
    next: (res: any) => {
      console.log('📊 Statuts congés:', res.data?.map((c: any) => c.statut));

      this.demandesCongesEnAttente = (res.data ?? []).filter(
        (c: any) => c.statut?.trim() === 'En attente'
      ).length;

      console.log('📊 Compteur:', this.demandesCongesEnAttente);
    },
    error: (err) => console.error('❌ Erreur compteur congés:', err)
  });
}


   // ─── pauses  ──────────────────────────────────────────────────────────────
  chargerDemandesPausesEnAttente() {
    const raisonsPredefinies = [
      'toilettes', 'pause café', 'pause déjeuner', 'pause prière', 'pause cigarette'
    ];
    this.PauseService.getPauses().subscribe({
      next: (res: any) => {
        const toutes = res.data ?? [];

        // ✅ Stocker toutes les pauses pour le nettoyage socket
        this.toutesLesPauses = toutes;

        // ✅ Filtrer "Autre raison" en attente uniquement
        this.pausesEnAttente = toutes.filter((p: any) => {
          const raison = p.raison?.toLowerCase() ?? '';
          return !raisonsPredefinies.includes(raison) && p.statut === 'En attente';
        });

        // ✅ Badge = nombre réel
        this.demandesPausesEnAttente = this.pausesEnAttente.length;
      },
      error: (err) => console.error('❌ Pauses:', err)
    });
  }

  getPauseEnAttenteCount(): number {
    return this.demandesPausesEnAttente;
  }

 
 
  // ─── Calculer les statistiques ────────────────────────────────────────────
  private _calculerStats(): void {
    const today = new Date().toISOString().split('T')[0];
 
    this.totalEnvoyes = this.messages.filter(m =>
      m.message?.dateEnvoi?.startsWith(today)
    ).length;
 
    this.alertesActives = this.alertes.filter(a => !(a?.Lu)).length;
 
    const total   = this.messages.length;
    const lus     = this.messages.filter(m => m.estLu).length;
    this.tauxLecture = total > 0 ? Math.round((lus / total) * 100) : 0;
  }
 
  // ─── Marquer un message comme lu ──────────────────────────────────────────
  marquerLu(item: any): void {
    if (item.type === 'alerte') {
      if (item.estLu) return;
      const alerteKey = item.documentId ?? item.id;
      this.AlerteService.setLu(alerteKey).subscribe({
        next: () => {
          const alerteRaw = this.alertes.find(a => Number(a.id) === Number(item.id));
          if (alerteRaw) alerteRaw.Lu = true;
          item.estLu = true;
          this._calculerStats();
          this.cdr.detectChanges();
        },
        error: (err) => console.error('❌ Marquer alerte lue:', err)
      });
      return;
    }
    if (item.estLu) return;
    const messageKey = item.documentId ?? item.id;
    this.messageService.setLu(messageKey).subscribe({
      next: () => {
        item.estLu = true;
        const msgRaw = this.messages.find(m => Number(m.id) === Number(item.id));
        if (msgRaw) msgRaw.estLu = true;
        this._calculerStats();
        this.cdr.detectChanges();
      },
      error: (err) => console.error('❌ Marquer lu:', err)
    });
  }
 
  // ─── Marquer tous les messages comme lus ─────────────────────────────────
  marquerTousLus(): void {
    const messagesNonLus = this.messages.filter(m => !m.estLu);
    messagesNonLus.forEach((m) => {
      const messageKey = m.documentId ?? m.id;
      this.messageService.setLu(messageKey).subscribe({
        next: () => { m.estLu = true; this._calculerStats(); this.cdr.detectChanges(); },
        error: (err) => console.error('❌ Marquer message lu:', err)
      });
    });

    const alertesNonLues = this.alertes.filter(a => !(a?.Lu ?? a?.estLu));
    alertesNonLues.forEach((a) => {
      const alerteKey = a.documentId ?? a.id;
      this.AlerteService.setLu(alerteKey).subscribe({
        next: () => { a.Lu = true; this._calculerStats(); this.cdr.detectChanges(); },
        error: (err) => console.error('❌ Marquer alerte lue:', err)
      });
    });
  }
 
  // ─── Ouvrir le modal d'envoi ──────────────────────────────────────────────
  ouvrirModal(): void {
    this.selectedEmploye = '';
    this.sujetMsg        = '';
    this.contenuMsg      = '';
    this.prioriteMsg     = 'normale';
    this.envoyerATous    = false;
    this.displayModal    = true;
  }
 
  fermerModal(): void       { this.displayModal = false; }
  fermerModalOverlay(e: any): void { if (e.target.classList.contains('modal-overlay')) this.fermerModal(); }
 
  
  // ─── Envoyer une notification à un employé ou à tous ─────────────────────
  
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
    this.envoiEnCours = false;
    return;
  }

  const payload = {
    sujet     : this.sujetMsg,
    contenu   : this.contenuMsg,
    priorite  : this.prioriteMsg,
    dateEnvoi : new Date().toISOString(),
    expediteur: this.adminUser?.documentId ?? this.adminUser?.id
  };

  this.messageService.createMessage(payload).subscribe({
    next: (res: any) => {
      const messageId  = res.data.id;
      const documentId = res.data.documentId;
      let count = 0;

      destinataires.forEach(emp => {
        const userId = emp.compte?.id ?? emp.id;

        this.messageService.createDestinataireMessage({
          estLu       : false,
          message     : messageId,
          destinataire: userId
        }).subscribe({
          next: () => {
            // ✅ Émettre l'événement socket APRÈS la création en base
            this.socketService.emitNotification('nouvelle_message', {
              destinataireId: userId,          // ← filtrage côté drawer employé
              messageId      : messageId,
              documentId     : documentId,
              sujet          : this.sujetMsg,
              contenu        : this.contenuMsg,
              priorite       : this.prioriteMsg,
              dateEnvoi      : new Date().toISOString(),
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
      this._afficherToast('Erreur lors de l\'envoi.', 'error');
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
 
  // ─── Filtres & recherche ──────────────────────────────────────────────────
 
setPeriode(p: 'tous' | 'aujourd_hui' | 'semaine' | 'mois'): void {
  this.selectedPeriode = p;
}
 
private _estDansPeriode(dateStr: string): boolean {
  if (this.selectedPeriode === 'tous') return true;
 
  const date = new Date(dateStr);
  const now  = new Date();
 
  if (this.selectedPeriode === 'aujourd_hui') {
    return date.toDateString() === now.toDateString();
  }
 
  if (this.selectedPeriode === 'semaine') {
    const lundi = new Date(now);
    const jour  = now.getDay() === 0 ? 6 : now.getDay() - 1;
    lundi.setDate(now.getDate() - jour);
    lundi.setHours(0, 0, 0, 0);
    return date >= lundi;
  }
 
  if (this.selectedPeriode === 'mois') {
    return (
      date.getMonth()    === now.getMonth() &&
      date.getFullYear() === now.getFullYear()
    );
  }
 
  return true;
}
 
// ─── Filtres & recherche ──────────────────────────────────────────────────
setFiltre(f: 'tous' | 'messages' | 'alertes'): void { this.filtreActif = f; }
 
private transformMessages(data: any[]): any[] {
  return data.map(d => ({
    id         : d.id,
    documentId : d.documentId,
    type       : 'message',
    estLu      : d.estLu,
    sujet      : d.message?.sujet    ?? '(sans sujet)',
    contenu    : d.message?.contenu  ?? '',
    priorite   : d.message?.priorite ?? 'normale',
    dateEnvoi  : d.message?.dateEnvoi ?? d.createdAt,
    dateTri    : new Date(d.message?.dateEnvoi ?? d.createdAt).getTime(),
    expediteur : d.message?.expediteur
  }));
}
 
private transformAlertes(data: any[]): any[] {
  return data.map(a => ({
    id         : a.id,
    documentId : a.documentId,
    type       : 'alerte',
    estLu      : a?.Lu ?? false,
    employeNom :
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
 
  // ✅ Filtre par période
  items = items.filter(i => this._estDansPeriode(i.dateEnvoi));
 
  // Tri décroissant
  items.sort((a, b) => b.dateTri - a.dateTri);
 
  // Recherche texte
  const q = this.recherche?.trim().toLowerCase();
  if (q) {
    items = items.filter(i =>
      i.sujet?.toLowerCase().includes(q)      ||
      i.contenu?.toLowerCase().includes(q)    ||
      i.message?.toLowerCase().includes(q)    ||
      i.employeNom?.toLowerCase().includes(q)
    );
  }
 
  return items;
}
 
 
  getNonLusCount(): number {
    return this.messages.filter(m => !m.estLu).length
         + this.alertes.filter(a => !(a?.Lu ?? a?.estLu)).length;
  }
 
  // ─── Utilitaires d'affichage ──────────────────────────────────────────────
  formatDate(dateStr: string): string {
    if (!dateStr) return '--';
    const d    = new Date(dateStr);
    const now  = new Date();
    const diff = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (diff < 1)  return 'À l\'instant';
    if (diff < 60) return `Il y a ${diff} min`;
    if (diff < 1440) return `Il y a ${Math.floor(diff / 60)}h`;
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }
 
  getPrioriteClass(p: string): string {
    if (p === 'haute')  return 'badge-haute';
    if (p === 'basse')  return 'badge-basse';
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
 
  getNomEmploye(emp: any): string {
    if (!emp) return 'Employé inconnu';
    const nomComplet = emp.nomComplet ?? `${emp.prenom ?? ''} ${emp.nom ?? ''}`.trim();
    return nomComplet || emp.username || emp.email || `Utilisateur #${emp.id ?? 'inconnu'}`;
  } 
}


