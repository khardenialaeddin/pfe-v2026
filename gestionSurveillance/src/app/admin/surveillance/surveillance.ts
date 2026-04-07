import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SocketService } from '../../Services2/socket-service';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { EmployeService } from '../../Services/employe';
import { CongesService } from '../../Services/conges';
import { Alertes } from '../../Services2/alertes';
import { Subscription } from 'rxjs';
import { Pause } from '../../Services2/pause';
import { MessageService } from '../../Services2/message';

@Component({
  selector: 'app-surveillance',
  imports: [CommonModule, FormsModule, CustomNotification],
  templateUrl: './surveillance.html',
  styleUrl: './surveillance.css',
})
export class Surveillance {

  user: any = null;
  loading = false;

  // ─── Données ──────────────────────────────────────────────────────────────
  employesActifs: any[] = [];
  agentsConnectes: { [k: string]: any } = {};
  alertes: any[] = [];
  messages: any[] = [];

  alertesNonLuesCount: number = 0;
  messagesNonLuesCount: number = 0;
  captures: { [empId: number]: any } = {};
  activitesSouris: { [empId: number]: any } = {};

  // ─── Stats getters ────────────────────────────────────────────────────────
  get nbActifs() { return this.employesActifs.filter(e => e.statut === 'Actif').length; }
  get nbEnPause() { return this.employesActifs.filter(e => e.statut === 'En pause').length; }
  get nbSurveilles() { return this.employesActifs.filter(e => this.isAgentActif(e)).length; }

  // ─── Modal ────────────────────────────────────────────────────────────────
  modalOuvert = false;
  employeSelectionne: any = null;
  modalLoading = false;
  nbCapturesJour = 0;
  nbAlertesEmploye = 0;

  // ─── Badges sidebar ───────────────────────────────────────────────────────
  toutesLesPauses: any[] = [];
  pausesEnAttente: any[] = [];
  demandesCongesEnAttente = 0;
  demandesPausesEnAttente = 0;

  private titleInterval: any;
  private subscriptions: Subscription[] = [];
  private subs = this.subscriptions;

  sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;

  constructor(private messageService: MessageService,
    private pauseService: Pause,
    private AlerteService: Alertes,
    private employeService: EmployeService,
    private CongeService: CongesService,
    private socketService: SocketService,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const raw = localStorage.getItem('user');
      this.user = raw ? JSON.parse(raw) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  toDashbord() { this.router.navigate(['/admin/dashboard']); }
  toProjets() { this.router.navigate(['/admin/projets']); }
  ToEmployee() { this.router.navigate(['/admin/employes']); }
  ToConges() { this.router.navigate(['/admin/conges']); }
  toPauses() { this.router.navigate(['/admin/pauses']); }
  toNotifications() { this.router.navigate(['/admin/notifications']); }


  logout() {
    localStorage.removeItem('user');
    localStorage.removeItem('jwt');
    this.router.navigate(['/login']);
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

  @ViewChild('notif') notification!: CustomNotification;

  ngOnInit() {
    this.isReady = true;
    this.chargerEmployesActifs();
    this.chargerDemandesPausesEnAttente();
    this.chargerDemandesEnAttente();
    this.chargerNotifications();


    // agent_liste → map complète des agents connectés
    this.subs.push(
      this.socketService.listenToNotifications('agent_liste').subscribe((data: any) => {
        this.ngZone.run(() => {
          this.agentsConnectes = data ?? {};
          this.cdr.detectChanges();
        });
      })
    );

    // ✅ capture_prise — normaliser les champs socket
    this.subs.push(
      this.socketService.listenToNotifications('capture_prise').subscribe((data: any) => {
        this.ngZone.run(() => {
          if (data?.employeId) {
            const empId = Number(data.employeId);
            const cap = {
              ...data,
              dateCapture: data.dateCapture ?? data.timestamp ?? new Date().toISOString(),
              tauxSimilarite: data.tauxSimilarite ?? data.taux ?? 0,
              alerteSimilarite: data.alerteSimilarite ?? data.alerte ?? false,
              raison: data.raison ?? 'temps_reel'
            };
            this.captures[empId] = cap;

            // ✅ Si modal ouvert pour cet employé → incrémenter nbCapturesJour
            if (this.modalOuvert && this.employeSelectionne?.id === empId) {
              this.nbCapturesJour++;
              if (cap.alerteSimilarite) this.nbAlertesEmploye++;
            }
          }
          this.cdr.detectChanges();
        });
      })
    );

    // ✅ activite_souris — normaliser les champs socket
    this.subs.push(
      this.socketService.listenToNotifications('activite_souris').subscribe((data: any) => {
        this.ngZone.run(() => {
          if (data?.employeId) {
            const empId = Number(data.employeId);
            this.activitesSouris[empId] = {
              ...data,
              positionX: data.positionX ?? data.position_x ?? data.x ?? null,
              positionY: data.positionY ?? data.position_y ?? data.y ?? null,
              inactive: data.inactive ?? data.inactif ?? false,
              dureeInactivite: data.dureeInactivite ?? data.duree_inactivite ?? 0,
              mouvements: data.mouvements ?? 0,
              timestamp: data.timestamp ?? new Date().toISOString()
            };
          }
          this.cdr.detectChanges();
        });
      })
    );

    // agent_statut
    this.subs.push(
      this.socketService.listenToNotifications('agent_statut').subscribe((data: any) => {
        this.ngZone.run(() => {
          const empId = Number(data?.employeId);
          if (!empId) return;
          const key = String(empId);
          if (!this.agentsConnectes[key]) {
            this.agentsConnectes[key] = { actif: false, journeeId: null };
          }
          this.agentsConnectes[key] = {
            ...this.agentsConnectes[key],
            actif: data?.actif === true,
            journeeId: data?.journeeId ?? this.agentsConnectes[key].journeeId
          };
          this.cdr.detectChanges();
        });
      })
    );

    // pause → vider données + changer statut
    ['pause_rapide_debut', 'pause_approuvee'].forEach(event => {
      this.subs.push(
        this.socketService.listenToNotifications(event).subscribe((data: any) => {
          this.ngZone.run(() => {
            const emp = this.employesActifs.find(e => Number(e.id) === Number(data.employeId));
            if (emp) {
              emp.statut = 'En pause';
              delete this.captures[emp.id];
              delete this.activitesSouris[emp.id];
            }
            this.cdr.detectChanges();
          });
        })
      );
    });

    // pause_fin → recharger données depuis Strapi
    this.subs.push(
      this.socketService.listenToNotifications('pause_fin').subscribe((data: any) => {
        this.ngZone.run(() => {
          const emp = this.employesActifs.find(e => Number(e.id) === Number(data.employeId));
          if (emp) {
            emp.statut = 'Actif';
            setTimeout(() => this._chargerDonneesEmploye(emp.id), 2000);
          }
          this.cdr.detectChanges();
        });
      })
    );


    ///////////// les alertes ( page notification )

    const alertSub = this.socketService.onNouvelleAlerte().subscribe((data) => {
      this.ngZone.run(() => {
        this.playNotificationSound();
        const titre = data.type === 'inactivite_souris' ? 'Inactivité Détectée' : 'Alerte Similarité';

        if (this.notification) {
          this.notification.show(
            titre,
            `L'employé ${data.employeNom} : ${data.message}`
          );
        }
        this.alertesNonLuesCount++;
        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(alertSub);

    /////////////////////////////////////////////////////////////////////////////////

    const subNettoyage = this.socketService.onNettoyagePauses().subscribe((data) => {
      this.ngZone.run(() => {
        const idSortie = data.employeId;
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

    ///////////////////////////// page conge ////////////////////////

    const subConge = this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
      this.ngZone.run(() => {
        this.playNotificationSound();
        this.flashTitle('Nouvelle demande de congé !');
        const nouveauConge = {
          ...data,
          employe: {
            nomComplet: data.employeNom,
            id: data.employeId,
            matricule: data.matricule,
          },
          statut: 'En attente',
          dateDemande: new Date().toISOString(),
          type: data.type,
          dateDebut: data.dateDebut,
          dateFin: data.dateFin,
          raison: data.raison,
          documentId: data.documentId,
        };
        if (this.notification) {
          this.notification.show('Nouvelle demande Congé !', `L'employé ${data.employeNom} a envoyé une demande.`);
        }
        this.demandesCongesEnAttente++;

        // Force la détection de changements
        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subConge);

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

    ////////////////////////////////////// nouvelle pause /////////////////////
    const subPause = this.socketService.listenToNotifications('nouvelle_demande_pause').subscribe((data) => {
      this.ngZone.run(() => {
        this.playNotificationSound();
        this.flashTitle('Nouvelle demande de pause !');
        if (this.notification) {
          this.notification.show(
            'Nouvelle demande de pause !',
            `${data.employeNom} demande une pause de ${data.duree} min — "${data.typePause}"`
          );
        }
        // ✅ Incrémenter le badge
        this.demandesPausesEnAttente++;
        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subPause);

  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
    if (this.titleInterval) clearInterval(this.titleInterval);
  }

  // ─── Chargement initial ───────────────────────────────────────────────────

  chargerEmployesActifs() {
    this.loading = true;
    this.employeService.GetAll().subscribe({
      next: (res: any) => {
        this.employesActifs = (res.data ?? []).filter((e: any) =>
          e.statut === 'Actif' || e.statut === 'En pause'
        );
        this.employesActifs.forEach(emp => {
          this._chargerDonneesEmploye(emp.id);
          this._pingAgent(emp.id);
        });
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => { console.error('❌ Employés:', err); this.loading = false; }
    });
  }

  // ✅ Ping pour récupérer l'état agent après refresh (l'agent ne ré-émet pas)
  private _pingAgent(empId: number) {
    this.socketService.pingAgent(empId).subscribe({
      next: (status: any) => {
        this.ngZone.run(() => {
          const key = String(empId);
          if (status?.connecte === true) {
            this.agentsConnectes[key] = {
              actif: status.actifEmploye === true,
              journeeId: status.journeeId ?? null,
              heure: new Date().toLocaleTimeString()
            };
          } else {
            // ✅ Ne pas effacer — juste marquer inactif si existait
            if (this.agentsConnectes[key]) {
              this.agentsConnectes[key] = { ...this.agentsConnectes[key], actif: false };
            }
          }
          this.cdr.detectChanges();
        });
      },
      error: () => { }
    });
  }

  // ✅ Charger dernière capture + souris depuis Strapi — normalisés
  private _chargerDonneesEmploye(empId: number) {
    this.AlerteService.getDerniereCapture(empId).subscribe({
      next: (cap) => {
        if (cap) { this.captures[empId] = cap; this.cdr.detectChanges(); }
      }
    });
    this.AlerteService.getDerniereActiviteSouris(empId).subscribe({
      next: (act) => {
        if (act) { this.activitesSouris[empId] = act; this.cdr.detectChanges(); }
      }
    });
  }

  chargerDemandesPausesEnAttente() {
    const predefinies = ['toilettes', 'pause café', 'pause déjeuner', 'pause prière', 'pause cigarette'];
    this.pauseService.getPauses().subscribe({
      next: (res: any) => {
        const toutes = res.data ?? [];
        this.toutesLesPauses = toutes;
        this.pausesEnAttente = toutes.filter((p: any) =>
          !predefinies.includes(p.raison?.toLowerCase() ?? '') && p.statut === 'En attente'
        );
        this.demandesPausesEnAttente = this.pausesEnAttente.length;
      }
    });
  }

  chargerDemandesEnAttente() {
    this.CongeService.getConges().subscribe({
      next: (res: any) => {
        this.demandesCongesEnAttente = (res.data ?? []).filter(
          (c: any) => c.statut?.trim() === 'En attente'
        ).length;
      }
    });
  }

  // ─── Sockets ──────────────────────────────────────────────────────────────


  getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ').map((n: any) => n[0]).join('').toUpperCase().slice(0, 2);
  }

  getPauseEnAttenteCount(): number { return this.demandesPausesEnAttente; }



  // ─── Charger toutes les notifications ( messages et alertes ) ───────────────────────────────────────────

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


  // ───────────────────────── Modal ──────────────────────────────────────────


  ouvrirModal(emp: any) {
    const memeEmploye = this.employeSelectionne?.id === emp.id && this.modalOuvert;

    this.employeSelectionne = emp;
    this.modalOuvert = true;
    this.modalLoading = true;


    if (!memeEmploye) {
      this.nbCapturesJour = 0;
      this.nbAlertesEmploye = 0;
    }

    this.AlerteService.getCapturesByEmploye(emp.id).subscribe({
      next: (caps: any[]) => {

        this.nbCapturesJour = caps.length;
        this.nbAlertesEmploye = caps.filter(c => c.alerteSimilarite === true).length;
        if (caps.length > 0) {
          this.captures[emp.id] = caps[0]; // déjà normalisé par le service
        }
        this.modalLoading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.modalLoading = false; }
    });

    // ✅ Recharger activité souris (force update à chaque ouverture)
    this.AlerteService.getDerniereActiviteSouris(emp.id).subscribe({
      next: (act) => {
        if (act) {
          this.activitesSouris[emp.id] = act;
          this.cdr.detectChanges();
        }
      }
    });

    if (!this.peutConsulterSurveillance(emp)) {
      this.notification?.show(
        'Mode lecture',
        emp?.statut === 'En pause'
          ? 'Employé en pause : données historiques affichées.'
          : 'Agent inactif : données historiques affichées.'
      );
    }
  }

  fermerModal() {
    this.modalOuvert = false;
    this.employeSelectionne = null;
  }

  fermerModalOverlay(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.fermerModal();
    }
  }

  // ─── Actions ──────────────────────────────────────────────────────────────

  demanderCapture(emp: any) {
    if (!this.isAgentActif(emp)) {
      this.notification?.show('Action refusée', 'Agent non connecté.');
      return;
    }
    this.socketService.emitNotification('demande_capture', {
      employeId: emp.id,
      employeNom: emp.nomComplet
    });
    this.notification?.show('Capture demandée', `Capture envoyée à ${emp.nomComplet}`);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  isAgentActif(emp: any): boolean {
    return this.agentsConnectes[String(emp?.id)]?.actif === true;
  }

  estEnPause(emp: any): boolean {
    return emp?.statut === 'En pause';
  }

  // ✅ Peut surveiller = agent actif ET pas en pause
  peutConsulterSurveillance(emp: any): boolean {
    return !!emp && !this.estEnPause(emp) && this.isAgentActif(emp);
  }

  getDernierCapture(empId: number): any { return this.captures[empId] ?? null; }
  getActiviteSouris(empId: number): any { return this.activitesSouris[empId] ?? null; }

  isActifRecemment(empId: number): boolean {
    const act = this.activitesSouris[empId];
    if (!act?.timestamp) return false;
    return (Date.now() - new Date(act.timestamp).getTime()) < 120000;
  }


  formatTimestamp(dateStr: string | Date): string {
    if (!dateStr) return '--';
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
    if (diff < 1) return 'À l\'instant';
    if (diff < 60) return `Il y a ${diff} min`;
    if (diff < 1440) return `Il y a ${Math.floor(diff / 60)}h`;
    const d = new Date(dateStr);
    return `${d.getDate()}/${d.getMonth() + 1}`;
  }

  formatHeure(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  }

  getInterpretation(cap: any): string {
    if (!cap) return '';
    if (cap.alerteSimilarite) return 'Alerte : captures trop similaires. L\'employé pourrait être inactif.';
    if (cap.tauxSimilarite >= 60) return 'L\'employé travaille activement. Changements significatifs détectés.';
    if (cap.tauxSimilarite >= 30) return 'Activité modérée détectée entre les captures.';
    return 'Peu de changements détectés. Vérifiez l\'activité de l\'employé.';
  }

  // Son de notification simple avec Web Audio API

  private playNotificationSound() {
    try {
      const ctx = new ((window as any).AudioContext || (window as any).webkitAudioContext)();
      const tone = (f: number, d: number, v: number, dur: number) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.type = 'sine'; o.frequency.value = f;
        const t0 = ctx.currentTime + d;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(v, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        o.start(t0); o.stop(t0 + dur);
      };
      tone(523, 0, 0.12, 0.4); tone(659, 0.05, 0.10, 0.35); tone(784, 0.10, 0.08, 0.3);
    } catch (e) { }
  }

  private flashTitle(msg: string) {
    const orig = document.title; let tog = false;
    if (this.titleInterval) clearInterval(this.titleInterval);
    this.titleInterval = setInterval(() => { document.title = tog ? msg : orig; tog = !tog; }, 1000);
    setTimeout(() => { clearInterval(this.titleInterval); document.title = orig; }, 10000);
  }
}