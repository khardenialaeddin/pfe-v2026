import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { EmployeService } from '../../Services/employe';
import { CongesService } from '../../Services/conges';
import { SocketService } from '../../Services2/socket-service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { Pause } from '../../Services2/pause';
import { Subscription } from 'rxjs';
import { MessageService } from '../../Services2/message';
import { Alertes } from '../../Services2/alertes';

@Component({
  selector: 'app-conges',
  imports: [CommonModule, FormsModule, CustomNotification],
  templateUrl: './conges.html',
  styleUrl: './conges.css',
})
export class Conges implements OnInit, OnDestroy {

  user: any = {};
  employes: any[] = [];
  selectedDemande: any;
  commentaireAdmin: string = '';

  conge: any;
  nom: any;
  jours: any;
  modeAction: 'approuver' | 'refuser' | null = null;

  message: string = '';
  displayModal: boolean = false;
  type: string = 'paye';

  searchQuery: string = '';
  activeFilter: string = 'En attente';

  conges: any[] = [];
  demandesPausesEnAttente: number = 0;

  // ✅ Listes pour le nettoyage socket au pointage sortie
  toutesLesPauses: any[] = [];
  pausesEnAttente: any[] = [];

  sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;

  alertesNonLuesCount: number = 0;
  messagesNonLuesCount: number = 0;
  messages: any[] = [];
  alertes: any[] = [];

  private titleInterval: any;
  private alertSub!: Subscription;
  private subscriptions: Subscription[] = [];

  constructor(private messageService: MessageService,
    private AlerteService: Alertes,
    private PauseService: Pause,
    private employeService: EmployeService,
    private congesService: CongesService,
    private router: Router,
    private socketService: SocketService,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  // ─── Navigation ───────────────────────────────────────────────────────────
  ToEmployee()      { this.router.navigate(['/admin/employes']);      }
  ToDashbord()      { this.router.navigate(['/admin/dashboard']);     }
  toPauses()        { this.router.navigate(['/admin/pauses']);        }
  toProjets()       { this.router.navigate(['/admin/projets']);       }
  toNotifications() { this.router.navigate(['/admin/notifications']); }
  toSurveillance()  { this.router.navigate(['/admin/surveillance']);  }

  // ─── Déconnexion ──────────────────────────────────────────────────────────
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

  @ViewChild('notif') notification!: CustomNotification;

  // ─── ngOnInit ─────────────────────────────────────────────────────────────
  ngOnInit() {
    this.isReady = true;
    if (!isPlatformBrowser(this.platformId)) return;

    const userData = localStorage.getItem('user');
    this.user = userData ? JSON.parse(userData) : null;
    if (!this.user) { this.router.navigate(['/login']); return; }

     // ── Alertes surveillance ──────────────────────────────────────────────
    const subAlerte =
      this.socketService.onNouvelleAlerte().subscribe((data) => {
        this.ngZone.run(() => {
          this.playNotificationSound();
          const titre = data.type === 'inactivite_souris'
            ? 'Inactivité Détectée' : 'Alerte Similarité';
          this.notification?.show(titre, `L'employé ${data.employeNom} : ${data.message}`);
          this.alertesNonLuesCount++;
          this.cdr.detectChanges();
        });
      });
    this.subscriptions.push(subAlerte);

     // ─── Réception des nouveaux messages (Chat/Contact) ─────────────────────────
    const subMessage = this.socketService.listenToNotifications('nouvelle_message').subscribe((data) => {
      this.ngZone.run(() => {

        this.playNotificationSound();
        this.flashTitle(`Nouveau message de ${data.employeNom}`);

        if (this.notification) {
          this.notification.show(
            'Nouveau Message reçu',
            `De ${data.employeNom} : "${data.sujet}"`
          );
        }
        this.messagesNonLuesCount++;

        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subMessage);

    // ── Nouvelle demande de congé ────────────────────────────────────────────
    const subConge = this.socketService.listenToNotifications('nouvelle_demande_conge')
      .subscribe((data) => {
        this.ngZone.run(() => {
          const nouveauConge = {
            ...data,
            employe: {
              nomComplet: data.employeNom,
              id        : data.employeId,
              matricule : data.matricule,
            },
            statut     : 'En attente',
            dateDemande: new Date().toISOString(),
            type       : data.type,
            dateDebut  : data.dateDebut,
            dateFin    : data.dateFin,
            raison     : data.raison,
            documentId : data.documentId,
          };
          this.playNotificationSound();
          this.flashTitle('Nouvelle demande de congé !');
          this.conges = [nouveauConge, ...this.conges];
          this.notification?.show(
            'Nouvelle demande Congé !',
            `L'employé ${data.employeNom} a envoyé une demande.`
          );
          this.cdr.detectChanges();
        });
      });
    this.subscriptions.push(subConge);

    /////////////// Nettoyage des pauses au pointage sortie — avec ngZone + recalcul badge ////////////////
   const subNettoyage = this.socketService.onNettoyagePauses().subscribe((data) => {
  this.ngZone.run(() => {                         
    const idSortie  = data.employeId;
    const journeeId = data.journeeId;
    console.log(`🧹 Nettoyage des pauses pour l'employé : ${idSortie}`);

    const appartientEmploye = (pause: any) =>
      (journeeId ? pause.journee?.id === journeeId : false) ||
      Number(pause.journee?.employe?.id) === Number(idSortie) ||
      pause.journee?.employe?.documentId === idSortie;

    this.pausesEnAttente = this.pausesEnAttente.filter(p => !appartientEmploye(p));
    this.toutesLesPauses = this.toutesLesPauses.filter(p => !appartientEmploye(p));

    // ✅ Recalculer le badge
    this.demandesPausesEnAttente = this.pausesEnAttente.length;

    this.cdr.detectChanges(); 
  });
});
this.subscriptions.push(subNettoyage);
    // ── Nouvelle demande de pause ────────────────────────────────────────────
    const subPause = this.socketService.listenToNotifications('nouvelle_demande_pause')
      .subscribe((data) => {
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

    // ── Chargement initial ───────────────────────────────────────────────────
    this.employeService.GetAll().subscribe({
      next: (res) => { this.employes = res.data; },
      error: (err) => console.error('❌ Employés:', err)
    });

    this.congesService.getConges().subscribe({
      next: (res: any) => { this.conges = res.data; },
      error: (err) => console.error('❌ Congés:', err)
    });

    this.chargerDemandesPausesEnAttente();
    this.chargerNotifications();
  }

  // ─── ngOnDestroy ──────────────────────────────────────────────────────────
  ngOnDestroy() {
    if (this.alertSub)      this.alertSub.unsubscribe();
    if (this.titleInterval) clearInterval(this.titleInterval);
    this.subscriptions.forEach(s => s.unsubscribe());
  }

  // ─── Flash titre onglet ───────────────────────────────────────────────────

  toggleSidebar() {
  this.sidebarCollapsed = !this.sidebarCollapsed;
  localStorage.setItem('sidebar_collapsed', String(this.sidebarCollapsed));
}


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

  // ─── Son de notification ──────────────────────────────────────────────────
  private playNotificationSound() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const tone = (freq: number, delay: number, vol: number, dur: number) => {
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'sine'; osc.frequency.value = freq;
        const t0 = ctx.currentTime + delay;
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.start(t0); osc.stop(t0 + dur);
      };
      tone(523, 0,    0.12, 0.4);
      tone(659, 0.05, 0.10, 0.35);
      tone(784, 0.10, 0.08, 0.3);
    } catch (e) {
      console.warn('Son non disponible', e);
    }
  }

  // ─── Charger les pauses en attente (badge sidebar) ────────────────────────

get totalNotifications(): number {
    return this.alertesNonLuesCount + this.messagesNonLuesCount;
  }

  chargerNotifications(): void {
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

  // ✅ Utilisé dans le HTML pour le badge sidebar pauses
  getPauseEnAttenteCount(): number {
    return this.demandesPausesEnAttente;
  }

  // ─── Recherche & filtres ──────────────────────────────────────────────────
  
  getCountForFilter(filter: string): number {
  if (filter === 'Tous')       return this.conges.length;
  if (filter === 'En attente') return this.getEnAttenteCount();
  if (filter === 'Approuvés')  return this.getApprouvesCount();
  if (filter === 'Refusés')    return this.getRefusesCount();
  return 0;
}
  
  onSearch(event: Event) {
    this.searchQuery = (event.target as HTMLInputElement).value;
  }
  
    getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ')
      .map((n: any) => n[0])
      .join('')
      .toUpperCase();
  }
  

  setFilter(filter: string) {
    this.activeFilter = filter;
  }

  get filteredConges(): any[] {
    if (!this.conges) return [];
    const filterMap: Record<string, string> = {
      'Tous'      : '',
      'En attente': 'En attente',
      'Approuvés' : 'Approuvé',
      'Refusés'   : 'Réfusé'
    };
    const statutFiltre = filterMap[this.activeFilter];
    const query = this.searchQuery.toLowerCase().trim();
    return this.conges.filter(c => {
      const matchFilter = !statutFiltre || c.statut === statutFiltre;
      const matchSearch = !query || [
        c.employe?.nomComplet, c.type, c.statut, c.raison
      ].some(v => v?.toLowerCase().includes(query));
      return matchFilter && matchSearch;
    });
  }

  // ─── Compteurs statuts ────────────────────────────────────────────────────
  getEnAttenteCount(): number { return this.conges?.filter(c => c.statut === 'En attente').length ?? 0; }
  getApprouvesCount(): number { return this.conges?.filter(c => c.statut === 'Approuvé').length  ?? 0; }
  getRefusesCount()  : number { return this.conges?.filter(c => c.statut === 'Réfusé').length    ?? 0; }

  // ─── Modal ────────────────────────────────────────────────────────────────
  closeDialog()                       { this.displayModal = false; }
  closeDialogOnOverlay(e: MouseEvent) { this.displayModal = false; }
  stopPropagation(e: MouseEvent)      { e.stopPropagation(); }

  openDialog(conge: any, mode: 'approuver' | 'refuser') {
    this.selectedDemande  = conge;
    this.modeAction       = mode;
    this.nom              = conge.employe?.nomComplet;
    this.jours            = this.calculerJours(conge.dateDebut, conge.dateFin);
    this.displayModal     = true;
    this.commentaireAdmin = '';
  }

  // ─── Confirmation ─────────────────────────────────────────────────────────
  confirmer() {
    if      (this.modeAction === 'approuver') this.confirmApprouver();
    else if (this.modeAction === 'refuser')   this.confirmRefuser();
  }

  confirmApprouver() {
  if (!this.selectedDemande?.employe) return;
  const employeComplet = this.employes.find(e => e.id === this.selectedDemande.employe.id);
  if (!employeComplet?.type_conge) {
    alert("Erreur : Impossible de récupérer le solde de l'employé."); return;
  }
  const typeConge = this.selectedDemande.type;
  const nbJours   = this.jours;
  const soldeId   = employeComplet.type_conge.documentId || employeComplet.type_conge.id;

  this.congesService.updateConge(this.selectedDemande.documentId, {
    data: { statut: 'Approuvé', commentaire_admin: this.commentaireAdmin }
  }).subscribe({
    next: () => {
      if (typeConge !== 'sans-solde' && employeComplet.type_conge[typeConge] !== undefined) {
        const nouveau = employeComplet.type_conge[typeConge] - nbJours;
        this.employeService.updateSolde(soldeId, { [typeConge]: nouveau }).subscribe({
          next: () => {
            employeComplet.type_conge[typeConge] = nouveau;
            this.refreshLocalData('Approuvé');
            this._envoyerMessageDecision('Approuvé'); // ✅
          }
        });
      } else {
        this.refreshLocalData('Approuvé');
        this._envoyerMessageDecision('Approuvé'); // ✅
      }
    },
    error: (err) => console.error("Erreur approbation", err)
  });
}

confirmRefuser() {
  if (!this.selectedDemande?.employe) return;
  this.congesService.updateConge(this.selectedDemande.documentId, {
    data: { statut: 'Réfusé', commentaire_admin: this.commentaireAdmin }
  }).subscribe({
    next: () => {
      this.refreshLocalData('Réfusé');
      this._envoyerMessageDecision('Réfusé'); // ✅
    },
    error: (err) => console.error("Erreur refus", err)
  });
}

// ─── Envoyer message + notification socket après décision ────────────────
private _envoyerMessageDecision(statut: 'Approuvé' | 'Réfusé'): void {
  const emp        = this.selectedDemande.employe;
  const employeComplet = this.employes.find(e => e.id === this.selectedDemande.employe.id);
  const destinUserId = employeComplet?.compte?.id ?? emp?.id;
  if (!destinUserId) return;

  const approuve   = statut === 'Approuvé';
  const sujet      = approuve
    ? ` Congé approuvé — ${this.jours} jour(s)`
    : ` Congé refusé`;

  const contenu    = approuve
    ? `Votre demande de congé du ${this._formatDate(this.selectedDemande.dateDebut)} au ${this._formatDate(this.selectedDemande.dateFin)} a été approuvée.`
      + (this.commentaireAdmin ? `\n\nCommentaire : ${this.commentaireAdmin}` : '')
    : `Votre demande de congé du ${this._formatDate(this.selectedDemande.dateDebut)} au ${this._formatDate(this.selectedDemande.dateFin)} a été refusée.`
      + (this.commentaireAdmin ? `\n\nCommentaire : ${this.commentaireAdmin}` : '');

  const messagePayload = {
    sujet,
    contenu,
    priorite : approuve ? 'normale' : 'haute',
    dateEnvoi: new Date().toISOString(),
    expediteur: this.user?.documentId ?? this.user?.id
  };

  // 1 — Créer le message en base
  this.messageService.createMessage(messagePayload).subscribe({
    next: (res: any) => {
      const messageId  = res.data.id;
      const documentId = res.data.documentId;

      // 2 — Lier le destinataire
      this.messageService.createDestinataireMessage({
        estLu       : false,
        message     : messageId,
        destinataire: destinUserId
      }).subscribe({
        next: () => {
          // 3 — Notifier en temps réel via socket
          this.socketService.emitNotification('nouvelle_message', {
            destinataireId: destinUserId,
            messageId,
            documentId,
            sujet,
            contenu,
            priorite : messagePayload.priorite,
            dateEnvoi: messagePayload.dateEnvoi,
          });
          console.log(`✅ Notification "${statut}" envoyée à l'employé ${destinUserId}`);
        },
        error: (err) => console.error('❌ Lien destinataire:', err)
      });
    },
    error: (err) => console.error('❌ Création message décision:', err)
  });
}

// ─── Formater une date en dd/MM/yyyy ─────────────────────────────────────
private _formatDate(dateStr: string): string {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return `${d.getDate().toString().padStart(2,'0')}/${(d.getMonth()+1).toString().padStart(2,'0')}/${d.getFullYear()}`;
}

  private refreshLocalData(nouveauStatut: string) {
    this.selectedDemande.statut            = nouveauStatut;
    this.selectedDemande.commentaire_admin = this.commentaireAdmin;
    this.selectedDemande.updatedAt         = new Date().toISOString();
    this.displayModal = false;
  }

  // ─── Utilitaires ──────────────────────────────────────────────────────────
  calculerJours(debut: string, fin: string): number {
    if (!debut || !fin) return 0;
    return Math.ceil(Math.abs(new Date(fin).getTime() - new Date(debut).getTime()) / 86400000) + 1;
  }

  getAttachmentUrl(url: string): string { return `http://localhost:1337${url}`; }

  downloadFile(url: string, filename: string) {
    fetch(url).then(r => r.blob()).then(blob => {
      const a    = document.createElement('a');
      a.href     = window.URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      window.URL.revokeObjectURL(a.href);
    });
  }

  generateFileName(conge: any): string {
    const nom  = conge.employe?.nomComplet?.replace(/\s+/g, '_') || 'employe';
    const date = new Date(conge.dateDebut).toISOString().split('T')[0];
    // ✅ Vérification sécurisée — justificatif peut être null
    const ext  = conge.justificatif?.ext || '.pdf';
    return `justificatif_${nom}_${date}${ext}`;
  }
}