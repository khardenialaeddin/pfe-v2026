import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { EmployeService } from '../../Services/employe';
import { CongesService } from '../../Services/conges';
import { SocketService } from '../../Services2/socket-service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { Pause } from '../../Services2/pause';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-conges',
  imports: [CommonModule, FormsModule, CustomNotification],
  templateUrl: './conges.html',
  styleUrl: './conges.css',
})
export class Conges {

  user: any = {};
  employes: any[] = [];
  selectedDemande: any;
  commentaireAdmin: string = '';

  conge: any;
  nom: any;
  jours: any
  modeAction: 'approuver' | 'refuser' | null = null;

  message: string = '';

  displayModal: boolean = false;

  type: string = 'paye';

  searchQuery: string = '';
  activeFilter: string = 'Tous';

  conges: any[] = [];
  demandesPausesEnAttente: number = 0;

  private titleInterval: any;
  private alertSub!:Subscription;


  constructor(private PauseService:Pause,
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
      if (!this.user) {
        this.router.navigate(['/login']);
      }
    }
  }


  ToEmployee() { this.router.navigate(['/admin/employes']); }

  ToSurveillance() { }

  ToDashbord() { this.router.navigate(['/admin/dashboard']); }

  toPauses() { this.router.navigate(['/admin/pauses']); }

  toProjets() { this.router.navigate(['/admin/projets']); }

  toNotifications() { this.router.navigate(['/admin/notifications']); }

  toSurveillance(){ this.router.navigate(['/admin/surveillance']);}

  ////////////log out /////////////////////////////////////////////////////////////////
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }
/////////////ng on init ///////////////////////////////////////////////////////
 
@ViewChild('notif') notification!: CustomNotification
  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }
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
      this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
        // NgZone.run() force Angular à exécuter la mise à jour dans sa zone
        // (les callbacks Socket.IO s'exécutent hors zone par défaut)
        this.ngZone.run(() => {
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

           this.playNotificationSound();
          this.flashTitle('Nouvelle demande de congé !');
          // Nouvelle référence tableau → Angular ngFor détecte le changement
          this.conges = [nouveauConge, ...this.conges];

          if (this.notification) {
            this.notification.show('Nouvelle demande Congé !', `L'employé ${data.employeNom} a envoyé une demande.`);
          }

          // Force la détection de changements
          this.cdr.detectChanges();
        });
      });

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
            // ✅ Incrémenter le badge
            this.demandesPausesEnAttente++;
            this.cdr.detectChanges();
          });
        });

      this.employeService.GetAll().subscribe({
        next: (response) => {
          this.employes = response.data;
          console.log("Employés chargés :", this.employes);
        },
        error: (err) => console.error(err)
      });

      this.congesService.getConges().subscribe({
        next: (res: any) => {
          console.log('Congés trouvés:', res);
          this.conges = res.data;
        },
        error: (err) => {
          console.error('Erreur lors de la récupération des congés:', err);
        }
      });

       this.chargerDemandesPausesEnAttente();
    }
  }

  ngOnDestroy() {
    if (this.alertSub) this.alertSub.unsubscribe();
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

  // ─── Méthode ──────────────────────────────────────────────────────────────
chargerDemandesPausesEnAttente() {
  this.PauseService.getPauses().subscribe({
    next: (res: any) => {
      // ✅ Uniquement les pauses "Autre raison" en attente
      const raisonsPredefinies = [
        'toilettes', 'pause café', 'pause déjeuner',
        'pause prière', 'pause cigarette'
      ];

      this.demandesPausesEnAttente = (res.data ?? []).filter((p: any) => {
        const raison = p.raison?.toLowerCase() ?? '';
        return !raisonsPredefinies.includes(raison) && p.statut === 'En attente';
      }).length;
    },
    error: (err) => console.error('❌ Erreur compteur pauses:', err)
  });
}

  onSearch(event: Event) {
  this.searchQuery = (event.target as HTMLInputElement).value;
}

setFilter(filter: string) {
  this.activeFilter = filter;
}

get filteredConges(): any[] {
  if (!this.conges) return [];

  return this.conges.filter(conge => {
    // Filtre par statut
    const filterMap: Record<string, string> = {
      'Tous': '',
      'En attente': 'En attente',
      'Approuvés': 'Approuvé',
      'Refusés': 'Réfusé'
    };

    const statutFiltre = filterMap[this.activeFilter];
    const matchFilter = !statutFiltre || conge.statut === statutFiltre;

    // Filtre par recherche (nom, type, statut)
    const query = this.searchQuery.toLowerCase().trim();
    const matchSearch = !query || [
      conge.employe?.nomComplet,
      conge.type,
      conge.statut,
      conge.raison
    ].some(val => val?.toLowerCase().includes(query));

    return matchFilter && matchSearch;
  });
}



  //////////////////////////// Compte les demandes avec le statut 'En attente'//////////
  getEnAttenteCount(): number {
    return this.conges ? this.conges.filter(c => c.statut === 'En attente').length : 0;
  }

  ////////////////////////////// Compte les demandes avec le statut 'Approuvé'///////////
  getApprouvesCount(): number {
    return this.conges ? this.conges.filter(c => c.statut === 'Approuvé').length : 0;
  }


  //////////////////////////////// Compte les demandes avec le statut 'réfusé'///////////
  getRefusesCount(): number {
    return this.conges ? this.conges.filter(c => c.statut === 'Réfusé').length : 0;
  }

  ///////////////dialogue de commentaire //////////////////////////////////////////////////
  closeDialog() {
    this.displayModal = false;
  }

  closeDialogOnOverlay(event: MouseEvent) {
    this.displayModal = false;
  }

  stopPropagation(event: MouseEvent) {
    event.stopPropagation();
  }


  openDialog(conge: any, mode: 'approuver' | 'refuser') {
    this.selectedDemande = conge;
    this.modeAction = mode;

    this.nom = conge.employe?.nomComplet;
    this.jours = this.calculerJours(conge.dateDebut, conge.dateFin);

    this.displayModal = true;
    this.commentaireAdmin = '';
  }
  ///////////////confirmation  //////////////////////////////////////////////////
  confirmer() {
    if (this.modeAction === 'approuver') {
      this.confirmApprouver();
    } else if (this.modeAction === 'refuser') {
      this.confirmRefuser();
    }
  }

  confirmApprouver() {
    if (!this.selectedDemande || !this.selectedDemande.employe) return;

    const employeComplet = this.employes.find((e: any) => e.id === this.selectedDemande.employe.id);

    if (!employeComplet || !employeComplet.type_conge) {
      alert("Erreur : Impossible de récupérer le solde de l'employé.");
      return;
    }

    const typeConge = this.selectedDemande.type;
    const nbJours = this.jours;
    const soldeId = employeComplet.type_conge.documentId || employeComplet.type_conge.id;

    // 2. Mise à jour du statut du congé d'abord
    const congePayload = {
      data: {
        statut: 'Approuvé',
        commentaire_admin: this.commentaireAdmin
      }
    };

    this.congesService.updateConge(this.selectedDemande.documentId, congePayload).subscribe({
      next: () => {
        if (typeConge !== 'sans-solde' && employeComplet.type_conge[typeConge] !== undefined) {

          const nouveauSoldeValue = employeComplet.type_conge[typeConge] - nbJours;

          const soldeData = { [typeConge]: nouveauSoldeValue };

          this.employeService.updateSolde(soldeId, soldeData).subscribe({
            next: () => {
              employeComplet.type_conge[typeConge] = nouveauSoldeValue;
              this.refreshLocalData('Approuvé');
            }
          });
        } else {
          this.refreshLocalData('Approuvé');
        }
      },
      error: (err) => console.error("Erreur lors de l'approbation", err)
    });
  }

  /////////////// refuse demande  //////////////////////////////////////////////////

  confirmRefuser() {

    if (!this.selectedDemande || !this.selectedDemande.employe) return;


    const congePayload = {
      data: {
        statut: 'Réfusé',
        commentaire_admin: this.commentaireAdmin
      }
    };

    this.congesService.updateConge(this.selectedDemande.documentId, congePayload).subscribe({
      next: () => this.refreshLocalData('Réfusé'),
      error: (err) => console.error("Erreur lors du refus", err)
    });
  }

  private refreshLocalData(nouveauStatut: string) {
    this.selectedDemande.statut = nouveauStatut;
    this.selectedDemande.commentaire_admin = this.commentaireAdmin;
    this.selectedDemande.updatedAt = new Date().toISOString();
    this.displayModal = false;
  }

    ///////////////calculer duree  //////////////////////////////////////////////////

  calculerJours(debut: string, fin: string): number {
    if (!debut || !fin) return 0;
    const d1 = new Date(debut);
    const d2 = new Date(fin);
    const diff = Math.abs(d2.getTime() - d1.getTime());
    return Math.ceil(diff / (1000 * 60 * 60 * 24)) + 1;
  }

  // Pour le téléchargement, Strapi stocke les URLs relatives//////////////////////////
  getAttachmentUrl(url: string): string {
    return `http://localhost:1337${url}`;
  }




}

