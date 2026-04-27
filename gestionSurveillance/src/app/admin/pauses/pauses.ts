import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Pause } from '../../Services2/pause';
import { SocketService } from '../../Services2/socket-service';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { EmployeService } from '../../Services/employe';
import { CongesService } from '../../Services/conges';
import { Subscription } from 'rxjs';
import { MessageService } from '../../Services2/message';
import { Alertes } from '../../Services2/alertes';
import { Settings } from '../../settings';


@Component({
  selector: 'app-pauses',
  imports: [CommonModule, FormsModule, CustomNotification],
  templateUrl: './pauses.html',
  styleUrl: './pauses.css',
})
export class Pauses {

   user: any = null;
  loading: boolean = false;
 
  toutesLesPauses : any[] = [];
  pausesEnAttente : any[] = [];
  recapParEmploye : any[] = [];
 
  demandesCongesEnAttente: number = 0;
 
  private titleInterval: any;
  // ✅ Map employeId → pause active (toutes raisons)
  employesEnPause: { [employeId: number]: any } = {};
 
  private subs: Subscription[] = [];

  sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;
  isDarkMode = false;

  settings: any;
  alertesNonLuesCount: number = 0;
  messagesNonLuesCount: number = 0
  messages: any[] = [];
  alertes: any[] = [];
 
  constructor(private settingsService: Settings,
    private AlerteService: Alertes,
    private messageService  : MessageService,
    private PauseService    : Pause,
    private CongeService    : CongesService,
    private EmployeService  : EmployeService,
    private socketService   : SocketService,
    private ngZone          : NgZone,
    private cdr             : ChangeDetectorRef,
    private router          : Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }
 
  // ─── Navigation ───────────────────────────────────────────────────────────
  toDashbord()      { this.router.navigate(['/admin/dashboard']);    }
  toProjets()       { this.router.navigate(['/admin/projets']);      }
  ToEmployee()      { this.router.navigate(['/admin/employes']);     }
  ToConges()        { this.router.navigate(['/admin/conges']);       }
  toSurveillance()  { this.router.navigate(['/admin/surveillance']); }
  toNotifications() { this.router.navigate(['/admin/notifications']); }
   toSettings()     {  this.router.navigate(['/admin/settings']);     }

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

  toggleTheme() {
    this.isDarkMode = !this.isDarkMode;
    this.saveThemePreference();
  }

  private loadThemePreference() {
    if (!isPlatformBrowser(this.platformId)) return;
    this.isDarkMode = localStorage.getItem('admin_theme') === 'dark';
  }

  private saveThemePreference() {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem('admin_theme', this.isDarkMode ? 'dark' : 'light');
  }


  // ─── ngOnInit ─────────────────────────────────────────────────────────────
  @ViewChild('notif') notification!: CustomNotification;
 
  ngOnInit() {
    this.isReady =true;
    this.loadThemePreference();

    this.settingsService.getSettings().subscribe({
    next: (res: any) => {
      const data = Array.isArray(res?.data) ? res.data[0] : (res?.data ?? res);
      this.settings = data || this.settings;
      this.cdr.detectChanges();
      // ✅ Enregistrer les listeners APRÈS les settings
      this._enregistrerListeners();
    },
    error: () => {
      // Valeurs par défaut si settings inaccessible
      this._enregistrerListeners();
    }
  });

  // ── Chargement des données ────────────────────────────
  this.chargerPauses();
  this.chargerNotifications();
  this.chargerDemandesCongesEnAttente();
}
 
   
private _enregistrerListeners() {

  // Alertes surveillance
  this.subs.push(
    this.socketService.onNouvelleAlerte().subscribe((data) => {
      this.ngZone.run(() => {
        this.alertesNonLuesCount++;
        if (this.settings?.NotifAlerte !== false) {
          this.playNotificationSound();
          const titre = data.type === 'inactivite_souris'
            ? 'Inactivité Détectée' : 'Alerte Similarité';
          this.notification?.show(titre, `L'employé ${data.employeNom} : ${data.message}`);
        }
        this.cdr.detectChanges();
      });
    })
  );

  // Nouveaux messages
  this.subs.push(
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
        this.cdr.detectChanges();
      });
    })
  );

  // Nettoyage pauses à la sortie
  this.subs.push(
    this.socketService.onNettoyagePauses().subscribe((data) => {
      this.ngZone.run(() => {
        const idSortie  = data.employeId;
        const journeeId = data.journeeId;
        const filtrer = (liste: any[]) => liste.filter(p =>
          (journeeId ? p.journee?.id !== journeeId : true) &&
          p.journee?.employe?.id !== idSortie &&
          p.journee?.employe?.documentId !== idSortie
        );
        this.pausesEnAttente = filtrer(this.pausesEnAttente);
        this.toutesLesPauses = filtrer(this.toutesLesPauses);
        delete this.employesEnPause[idSortie];
        this.construireRecap();
        this.cdr.detectChanges();
      });
    })
  );

  // Nouvelle demande de pause
  this.subs.push(
    this.socketService.listenToNotifications('nouvelle_demande_pause').subscribe((data) => {
      this.ngZone.run(() => {
        if (this.settings?.notifPause !== false) {
          this.playNotificationSound();
          this.flashTitle('Nouvelle demande de pause !');
          this.notification?.show(
            'Nouvelle demande de pause !',
            `${data.employeNom} demande une pause de ${data.duree} min — "${data.typePause}"`
          );
        }
        this.chargerPauses();
        this.cdr.detectChanges();
      });
    })
  );

  // Pause rapide démarrée
  this.subs.push(
    this.socketService.listenToNotifications('pause_rapide_debut').subscribe((data) => {
      this.ngZone.run(() => {
        this.employesEnPause[data.employeId] = {
          raison : data.raison,
          dateFin: data.dateFin,
          statut : 'Approuvé'
        };
        this.chargerPauses();
        this.cdr.detectChanges();
      });
    })
  );

  // Fin de pause
  this.subs.push(
    this.socketService.listenToNotifications('pause_fin').subscribe((data) => {
      this.ngZone.run(() => {
        delete this.employesEnPause[data.employeId];
        this.chargerPauses();
        this.cdr.detectChanges();
      });
    })
  );

  // Nouvelle demande de congé
  this.subs.push(
    this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
      this.ngZone.run(() => {
        if (this.settings?.notifConge !== false) {
          this.playNotificationSound();
          this.flashTitle('Nouvelle demande de Congé !');
          this.notification?.show(
            'Nouvelle demande Congé !',
            `L'employé ${data.employeNom} a envoyé une demande.`
          );
        }
        this.demandesCongesEnAttente++;
        this.cdr.detectChanges();
      });
    })
  );
}
 

  countByStatut(statut: string): number {
  if (!this.toutesLesPauses?.length) return 0;
  return this.toutesLesPauses.filter(p => p.statut === statut).length;
}

ngOnDestroy() {
    this.subs.forEach(sub => sub.unsubscribe());
    if (this.titleInterval) clearInterval(this.titleInterval);
  }

///////////////////////// song et titre  /////////////////////////////////////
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

  // ─── Chargement ───────────────────────────────────────────────────────────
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

chargerPauses() {
  this.loading = true;

  this.PauseService.getPauses().subscribe({
    next: (res: any) => {
      const toutes = res.data ?? [];
      const raisonsPredefinies = [
        'toilettes', 'pause café', 'pause déjeuner',
        'pause prière', 'pause cigarette'
      ];

      // ── Employés actuellement en pause ───────────────────
      this.employesEnPause = {};
      toutes.forEach((p: any) => {
        const empId      = p.journee?.employe?.id;
        const estActive  = p.statut === 'Approuvé' && new Date(p.dateFin) > new Date();
        const journeeOuverte = !p.journee?.dateFin;
        if (empId && estActive && journeeOuverte) {
          this.employesEnPause[empId] = p;
        }
      });

      // ── Liste principale : Autre raison + journée en cours ──
      this.toutesLesPauses = toutes.filter((p: any) => {
        const estJourneeEnCours = !p.journee?.dateFin;
        const raison = p.raison?.toLowerCase() ?? '';
        const estRaisonAutre = !raisonsPredefinies.includes(raison);
        return estJourneeEnCours && estRaisonAutre;
      });

      this.pausesEnAttente = this.toutesLesPauses.filter(
        (p: any) => p.statut === 'En attente'
      );

      // ✅ Récapitulatif sur TOUTES les pauses (pas seulement aujourd'hui)
      this.construireRecap(toutes);

      this.loading = false;
    },
    error: (err) => {
      console.error('❌ Erreur:', err);
      this.loading = false;
    }
  });
}

// ✅ Méthode pour le HTML
estEnPause(employeId: number): boolean {
  return !!this.employesEnPause[employeId];
}

getPauseActive(employeId: number): any {
  return this.employesEnPause[employeId] ?? null;
}

getTempsRestant(dateFin: string): string {
  const diff = Math.floor((new Date(dateFin).getTime() - Date.now()) / 60000);
  if (diff <= 0) return 'Expirée';
  if (diff < 60) return `${diff} min restante(s)`;
  return `${Math.floor(diff / 60)}h ${diff % 60}min`;
}

 getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ')
      .map((n: any) => n[0])
      .join('')
      .toUpperCase();
  }

  // ─── Récapitulatif par employé ────────────────────────────────────────────
  
  construireRecap(toutesLesPauses?: any[]) {
  // ✅ Utiliser le paramètre si fourni, sinon this.toutesLesPauses
  const source = toutesLesPauses ?? this.toutesLesPauses;
  const map: { [nom: string]: any } = {};

  source.forEach((p: any) => {
    const nomComplet = p.journee?.employe?.nomComplet ?? 'Inconnu';

    if (!map[nomComplet]) {
      map[nomComplet] = {
        nomComplet,
        initiales       : this.getInitiales(nomComplet),
        employeId       : p.journee?.employe?.id,
        total           : 0,
        enAttente       : 0,
        approuvees      : 0,
        refusees        : 0,
        enPauseActuelle : null as any
      };
    }

    map[nomComplet].total++;

    const statut = p.statut?.toLowerCase().trim();
    if (statut === 'en attente')                    map[nomComplet].enAttente++;
    if (statut === 'approuvé' || statut === 'terminé') map[nomComplet].approuvees++;
    if (statut === 'refusé')                        map[nomComplet].refusees++;

    // Pause active en cours
    if (p.statut === 'Approuvé' && new Date(p.dateFin) > new Date()) {
      map[nomComplet].enPauseActuelle = p;
    }
  });

  this.recapParEmploye = Object.values(map)
    .sort((a, b) => b.total - a.total); // ✅ trier par total décroissant
}

  // ─── Approuver ────────────────────────────────────────────────────────────
  // Quand l'admin approuve : on recalcule dateFin à partir de maintenant
  // pour que le timer de l'employé démarre au bon moment

 approuver(pause: any) {

  const id      = pause.documentId || pause.id;
  const employe = pause.journee?.employe;

  const dateDebut  = new Date(pause.DateDebut);
  const dateFin    = new Date(pause.dateFin);
  const dureeMs    = dateFin.getTime() - dateDebut.getTime();
  const maintenant = new Date();
  const nouvelleFin = new Date(maintenant.getTime() + dureeMs);
  const dureeMin   = Math.floor(dureeMs / 60000);

  this.PauseService.updatePause(id, {
    statut   : 'Approuvé',
    DateDebut: maintenant.toISOString(),
    dateFin  : nouvelleFin.toISOString()
  }).subscribe({
    next: () => {

      // ✅ Mettre à jour statut employé → En pause
      const employeDocId = employe?.documentId;
      if (employeDocId && employe) {
        this.EmployeService.updateEmploye(employeDocId, {
          nomComplet  : employe.nomComplet,
          phone       : employe.phone,
          poste       : employe.poste,
          departement : employe.departement,
          localisation: employe.localisation,
          statut      : 'En pause'
        }).subscribe();
      }

      // ✅ Notifier l'employé via socket (timer démarre côté employé)
      this.socketService.emitNotification('pause_approuvee', {
        employeId: employe?.id,
        dateFin  : nouvelleFin.toISOString(),
        raison   : pause.raison
      });

      // ✅ Envoyer message + notification drawer
      this._envoyerMessageApprobation(pause, employe, dureeMin, nouvelleFin);

      this.chargerPauses();
    },
    error: (err) => console.error('❌ Erreur approbation:', err)
  });
}

private _envoyerMessageApprobation(

  pause: any,
  employe: any,
  dureeMin: number,
  nouvelleFin: Date
): void {
  if (!employe?.compte?.id) return;

  const sujet   = ` Demande de pause approuvée`;
  const contenu = `Votre demande de pause "${pause.raison}" a été approuvée.\n\n`
                + `Durée : ${dureeMin} min\n`
                + `Retour prévu : ${nouvelleFin.getHours().toString().padStart(2,'0')}:${nouvelleFin.getMinutes().toString().padStart(2,'0')}`;

  this.messageService.createMessage({
    sujet,
    contenu,
    priorite : 'normale',
    dateEnvoi: new Date().toISOString(),
    expediteur: this.user?.documentId ?? this.user?.id
  }).subscribe({
    next: (res: any) => {
      const messageId  = res.data.id;
      const documentId = res.data.documentId;

      this.messageService.createDestinataireMessage({
        estLu       : false,
        message     : messageId,
        destinataire: employe.compte.id
      }).subscribe({
        next: () => {
          // ✅ Notifier le drawer de l'employé en temps réel
          this.socketService.emitNotification('nouvelle_message', {
            destinataireId: employe.compte.id,
            messageId,
            documentId,
            sujet,
            contenu,
            priorite : 'normale',
            dateEnvoi: new Date().toISOString(),
          });
        },
        error: (err) => console.error('❌ Lien destinataire:', err)
      });
    },
    error: (err) => console.error('❌ Message approbation:', err)
  });
}

  // ─── Refuser ──────────────────────────────────────────────────────────────
 
  refuser(pause: any) {
  const id     = pause.documentId || pause.id;
  const employe = pause.journee?.employe;

  this.PauseService.updatePause(id, { statut: 'Refusé' }).subscribe({
    next: () => {
      // ✅ Notifier l'employé en temps réel
      this.socketService.emitNotification('pause_refusee', {
        employeId : employe?.id,
        employeNom: employe?.nomComplet,
        raison    : pause.raison,
        heure     : new Date().toLocaleTimeString()
      });

      // ✅ Envoyer un message dans le drawer de l'employé
      this._envoyerMessageRefus(pause, employe);

      this.chargerPauses();
    },
    error: (err) => console.error('❌ Erreur refus:', err)
  });
}

private _envoyerMessageRefus(pause: any, employe: any): void {
  if (!employe?.compte?.id) return;

  const sujet   = ` Demande de pause refusée`;
  const contenu = `Votre demande de pause "${pause.raison}" a été refusée par l'administrateur.`;

  this.messageService.createMessage({
    sujet,
    contenu,
    priorite : 'haute',
    dateEnvoi: new Date().toISOString(),
    expediteur: this.user?.documentId ?? this.user?.id
  }).subscribe({
    next: (res: any) => {
      const messageId  = res.data.id;
      const documentId = res.data.documentId;

      this.messageService.createDestinataireMessage({
        estLu       : false,
        message     : messageId,
        destinataire: employe.compte.id
      }).subscribe({
        next: () => {
          this.socketService.emitNotification('nouvelle_message', {
            destinataireId: employe.compte.id,
            messageId,
            documentId,
            sujet,
            contenu,
            priorite : 'haute',
            dateEnvoi: new Date().toISOString(),
          });
        },
        error: (err) => console.error('❌ Lien destinataire:', err)
      });
    },
    error: (err) => console.error('❌ Message refus:', err)
  });
}

  // ─── Badge congés sidebar ─────────────────────────────────────────────────
  chargerDemandesCongesEnAttente() {
    this.CongeService.getConges().subscribe({
      next: (res: any) => {
        this.demandesCongesEnAttente = (res.data ?? []).filter(
          (c: any) => c.statut?.trim() === 'En attente'
        ).length;
      },
      error: (err) => console.error('❌ Erreur compteur congés:', err)
    });
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────
  getInitiales(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ')
      .map((n: string) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }

  formatHeure(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  }

  formatDuree(debut: string, fin: string): string {
    if (!debut || !fin) return '--';
    const diff = Math.floor(
      (new Date(fin).getTime() - new Date(debut).getTime()) / 60000
    );
    if (diff < 60) return `${diff} min`;
    const h = Math.floor(diff / 60);
    const m = diff % 60;
    return m > 0 ? `${h}h ${m}min` : `${h}h`;
  }

  getPauseEnAttenteCount(): number {
    return this.pausesEnAttente.length;
  }
}
