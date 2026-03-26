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


@Component({
  selector: 'app-pauses',
  imports: [CommonModule, FormsModule, CustomNotification],
  templateUrl: './pauses.html',
  styleUrl: './pauses.css',
})
export class Pauses {

  user: any = null;
  loading: boolean = false;

  // ─── Données ──────────────────────────────────────────────────────────────
  // Toutes les pauses "Autre raison" uniquement
  toutesLesPauses:  any[] = [];
  pausesEnAttente:  any[] = [];
  recapParEmploye:  any[] = [];

  // ─── Badges sidebar ───────────────────────────────────────────────────────
  demandesCongesEnAttente: number = 0;

  private titleInterval: any;


  private alertSub!:Subscription;

  constructor(
    private PauseService:  Pause,
    private CongeService: CongesService,
    private EmployeService: EmployeService,
    private socketService: SocketService,
    private ngZone:        NgZone,
    private cdr:           ChangeDetectorRef,
    private router:        Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  // ─── Navigation ───────────────────────────────────────────────────────────
  toDashbord()      { this.router.navigate(['/admin/dashboard']); }
  toProjets()       { this.router.navigate(['/admin/projets']); }
  ToEmployee()      { this.router.navigate(['/admin/employes']); }
  ToConges()        { this.router.navigate(['/admin/conges']); }
  toSurveillance(){ this.router.navigate(['/admin/surveillance']);}
  toNotifications() { this.router.navigate(['/admin/notifications']); }

  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

  // ─── ngOnInit ─────────────────────────────────────────────────────────────
 @ViewChild('notif') notification!: CustomNotification;
  ngOnInit() {
    this.chargerPauses();
    this.chargerDemandesCongesEnAttente();
    
     this.alertSub = this.socketService.onNouvelleAlerte().subscribe((data) => {
      this.ngZone.run(() => {
        this.playNotificationSound();
        
        const titre = data.type === 'inactivite_souris' ? 'Inactivité Détectée' : 'Alerte Similarité';

        if (this.notification) {
          this.notification.show(
            titre,
            `L'employé ${data.employeNom} : ${data.message}`
          );
        }
        this.cdr.detectChanges();
      });
    });

          // Dans ngOnInit ou le constructeur
     // Dans votre classe de composant
  this.socketService.onNettoyagePauses().subscribe((data) => {
    const idSortie = data.employeId;
    console.log(`🧹 Nettoyage des pauses pour l'employé : ${idSortie}`);

    this.pausesEnAttente = this.pausesEnAttente.filter(pause => 
      pause.journee?.employe?.id !== idSortie && 
      pause.journee?.employe?.documentId !== idSortie
    );

    // 3. Mise à jour de la liste globale (historique de la session)
    this.toutesLesPauses = this.toutesLesPauses.filter(pause => 
      pause.journee?.employe?.id !== idSortie && 
      pause.journee?.employe?.documentId !== idSortie
    );
    this.construireRecap(); 
  });


    // ✅ Socket — nouvelle demande de pause "Autre raison" en temps réel
    this.socketService.listenToNotifications('nouvelle_demande_pause').subscribe((data) => {
      this.ngZone.run(() => {
         this.playNotificationSound();
          this.flashTitle('Nouvelle demande de pause !');
        if (this.notification) {
          this.notification.show(
            'Nouvelle demande de pause !',
            `${data.employeNom} demande une pause de ${data.duree} min — "${data.typePause}"`
          );
        }
        // ✅ Recharger pour afficher la nouvelle demande immédiatement
        this.chargerPauses();
        this.cdr.detectChanges();
      });
    });

    // ✅ Socket — badge congés
    this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
      this.ngZone.run(() => {
         this.playNotificationSound();
          this.flashTitle('Nouvelle demande de Congé !');
        if (this.notification) {
            this.notification.show('Nouvelle demande Congé !', `L'employé ${data.employeNom} a envoyé une demande.`);
          }
        this.demandesCongesEnAttente++;
        this.cdr.detectChanges();
      });
    });
  }

  countByStatut(statut: string): number {
  if (!this.toutesLesPauses?.length) return 0;
  return this.toutesLesPauses.filter(p => p.statut === statut).length;
}

ngOnDestroy() {
    if (this.alertSub) this.alertSub.unsubscribe();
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
  // On ne charge que les pauses "Autre raison" car ce sont les seules
  // qui nécessitent une approbation manuelle

 chargerPauses() {
  this.loading = true;

  this.PauseService.getPauses().subscribe({
    next: (res: any) => {
      const toutes = res.data ?? [];

      this.toutesLesPauses = toutes.filter((p: any) => {
        // Condition sur la journée en cours
        const estJourneeEnCours = p.journee?.dateFin === null || p.journee?.dateFin === undefined;
        
        // Condition sur la raison "Autre"
        const raison = p.raison?.toLowerCase() ?? '';
        const raisonsPredefinies = [
          'toilettes', 'pause café', 'pause déjeuner',
          'pause prière', 'pause cigarette'
        ];
        const estRaisonAutre = !raisonsPredefinies.includes(raison);

        return estJourneeEnCours && estRaisonAutre;
      });

      // 2. Filtrer celles en attente parmi les sessions actives
      this.pausesEnAttente = this.toutesLesPauses.filter(
        (p: any) => p.statut === 'En attente'
      );

      this.construireRecap();
      this.loading = false;
      
      console.log('📊 Pauses actives chargées:', this.toutesLesPauses.length);
    },
    error: (err) => {
      console.error('❌ Erreur:', err);
      this.loading = false;
    }
  });
}

  // ─── Récapitulatif par employé ────────────────────────────────────────────
  construireRecap() {
    const map: { [nom: string]: any } = {};

    this.toutesLesPauses.forEach((p: any) => {
      const nomComplet = p.journee?.employe?.nomComplet ?? 'Inconnu';

      if (!map[nomComplet]) {
        map[nomComplet] = {
          nomComplet,
          initiales  : this.getInitiales(nomComplet),
          total      : 0,
          enAttente  : 0,
          approuvees : 0,
          refusees   : 0
        };
      }

      map[nomComplet].total++;
      if (p.statut === 'En attente') map[nomComplet].enAttente++;
      if (p.statut === 'Approuvé' ||p.statut === 'Terminé')   map[nomComplet].approuvees++;
      if (p.statut === 'Refusé')     map[nomComplet].refusees++;
    });

    this.recapParEmploye = Object.values(map);
  }

  // ─── Approuver ────────────────────────────────────────────────────────────
  // Quand l'admin approuve : on recalcule dateFin à partir de maintenant
  // pour que le timer de l'employé démarre au bon moment

  approuver(pause: any) {
    const id = pause.documentId || pause.id;

    // ✅ Calculer la durée originale demandée
    const dateDebut  = new Date(pause.DateDebut);
    const dateFin    = new Date(pause.dateFin);
    const dureeMs    = dateFin.getTime() - dateDebut.getTime();

    // ✅ Nouvelle dateFin = maintenant + durée demandée
    const maintenant    = new Date();
    const nouvelleFin   = new Date(maintenant.getTime() + dureeMs);

    this.PauseService.updatePause(id, {
      statut   : 'Approuvé',
      DateDebut: maintenant.toISOString(),
      dateFin  : nouvelleFin.toISOString()
    }).subscribe({
      next: () => {
        console.log('✅ Pause approuvée');

        // ✅ Mettre à jour le statut employé → En pause
        const employeDocId = pause.journee?.employe?.documentId;
        const employe      = pause.journee?.employe;
        if (employeDocId && employe) {
          this.EmployeService.updateEmploye(employeDocId, {
            nomComplet   : employe.nomComplet,
            phone        : employe.phone,
            poste        : employe.poste,
            departement  : employe.departement,
            localisation : employe.localisation,
            statut       : 'En pause'
          }).subscribe();
        }

        this.socketService.emitNotification('pause_approuvee', {
        employeId: employe?.id, 
        dateFin: nouvelleFin.toISOString(),
        raison: pause.raison
      });

        this.chargerPauses();
      },
      error: (err) => console.error('❌ Erreur approbation:', err)
    });
  }

  // ─── Refuser ──────────────────────────────────────────────────────────────
  refuser(pause: any) {
    const id = pause.documentId || pause.id;

    this.PauseService.updatePause(id, {
      statut: 'Refusé'
    }).subscribe({
      next: () => {
        console.log('✅ Pause refusée');
        this.chargerPauses();
      },
      error: (err) => console.error('❌ Erreur refus:', err)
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