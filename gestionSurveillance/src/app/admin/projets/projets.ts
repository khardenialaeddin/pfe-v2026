import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { Projects } from '../../Services/projects';
import { Projet } from '../../Models/Projet';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { EmployeService } from '../../Services/employe';
import { Router, ActivatedRoute } from '@angular/router';
import { forkJoin, of, Subscription, switchMap } from 'rxjs';
import { Affectation } from '../../Services/affectation';
import { SocketService } from '../../Services2/socket-service';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { Rapport } from '../../Services2/rapport';
import { CongesService } from '../../Services/conges';
import { Pause } from '../../Services2/pause';
import { MessageService } from '../../Services2/message';
import { Alertes } from '../../Services2/alertes';
import { Settings } from '../../settings';


@Component({
  selector: 'app-projets',
  imports: [CommonModule, FormsModule,CustomNotification],
  templateUrl: './projets.html',
  styleUrl: './projets.css',
})
export class Projets {


  user: any = {};
  projects: any[] = [];

  showModal: boolean = false;
  formSubmitted = false;
  message:any;

  idemploye: string = '';
  ARTtId: string = '';
  docId: string = '';

  rapportsTotal:   number = 0;
  projetsActifs:   number = 0;
  projetsDepasses: number = 0;

  today: string = new Date().toISOString().split('T')[0];

  messageError: string = '';
  isLoading: boolean = false;
  minDate: string = '';
  maxDate: string = '';


  titre: string = '';
  description: string = '';
  dateLimite: Date = new Date();
  employes: any[] = [];
  selectedEmployes: any[] = [];
  selectedCount: number = 0;
  affectations: any[] = [];
  affectationsByProject: any[] = [];
  totalAffectations: number = 0;

  selectedProject:any;
  displayEditModal:any;
  editSelectedEmployes: any[] = []; 
  editSelectedCount: number = 0;   

  showDeleteConfirm: boolean = false;
  projectToDelete: any = null;

  rapportsParProjet: { [projetId: number]: number | undefined } = {};
  heuresParProjet:   { [projetId: number]: number | undefined } = {};

  // ─── Filtrage & Recherche ─────────────────────────────────────────────────
  searchQuery:    string = '';
  filtreStatut:   string = 'tous'; // 'tous' | 'actif' | 'cloture'

  demandesCongesEnAttente: number = 0;
  demandesPausesEnAttente: number = 0;

  messages: any[] = [];
  messagesNonLuesCount: number = 0;
  alertesNonLuesCount: number = 0;
  alertes: any[] = [];

  // ─── Sidebar state ──────────────────────────────────────────────────────
   sidebarCollapsed: boolean = this.getSidebarState();
    isReady = false;
    isDarkMode = false;

// ─── Modal rapports projet ────────────────────────────────────────────────
  displayRapportsModal: boolean = false;
  selectedProjetRapports: any = null;
  lignesRapportProjet: any[] = [];
  lignesFiltrees: any[] = [];
  loadingRapports: boolean = false;

  // Filtres
  filtreEmployeRapport: string = '';
  filtreDateDebut: string = '';
  filtreDateFin: string = '';
  viewMode: 'cards' | 'table' = 'table';


  // ✅ Listes pour le nettoyage socket au pointage sortie
  toutesLesPauses: any[] = [];
  pausesEnAttente: any[] = [];

  private titleInterval: any;
  private alertSub!: Subscription;
  private subscriptions: Subscription[] = [];

  settings: any;

  constructor(private settingsService: Settings,
    private messageService: MessageService,
    private AlerteService: Alertes,
    private PauseService:Pause,
    private CongeService:CongesService,
    private EmployeService:EmployeService,
    private RapportService: Rapport,
    private socketService: SocketService,
      private ngZone: NgZone,
      private cdr: ChangeDetectorRef,
    private ProjectsService: Projects,
    private AffectationService: Affectation,
    private router: Router, private route: ActivatedRoute, @Inject(PLATFORM_ID) private platformId: Object

  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      console.log('Utilisateur chargé depuis localStorage :', this.user);
      if (!this.user) {
        this.router.navigate(['/login']);
      }
    }
  }

  ToEmployee() { this.router.navigate(['/admin/employes']); }

   toSurveillance(){ this.router.navigate(['/admin/surveillance']);}

  ToConges() { this.router.navigate(['/admin/conges']); }

  toPauses() { this.router.navigate(['/admin/pauses']); }

  toDashbord() { this.router.navigate(['/admin/dashboard']); }

  toNotifications() { this.router.navigate(['/admin/notifications']); }
    toSettings()     {  this.router.navigate(['/admin/settings']);     }


 //////////////////log out/////////////////////////////////////////////////////////////// 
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


   //////////////////ng On Init ///////////////////////////////////////////////////////////
    @ViewChild('notif') notification!: CustomNotification
  ngOnInit() {
  this.isReady = true;
  this.loadThemePreference();

  const today = new Date();
  const twoYearsLater = new Date(today);
  twoYearsLater.setFullYear(twoYearsLater.getFullYear() + 2);
  this.maxDate = twoYearsLater.toISOString().split('T')[0];

  this._chargerDonnees();

  this.settingsService.getSettings().subscribe({
    next: (res: any) => {
      const data = Array.isArray(res?.data) ? res.data[0] : (res?.data ?? res);
      this.settings = data || this.settings;
      this.cdr.detectChanges();
      this._enregistrerSocketListeners();
    },
    error: () => this._enregistrerSocketListeners()
  });

  this.chargerDemandesEnAttente();
  this.chargerDemandesPausesEnAttente();
  this.chargerNotifications();
}



private _chargerDonnees() {
  this.ProjectsService.GetAll().subscribe((res) => {
    this.projects = res.data;
    this.totalAffectations = this.projects.reduce(
      (total, project) => total + (project.affectations?.length || 0), 0
    );
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    this.projetsActifs   = this.projects.filter(p => !p.datelimite || new Date(p.datelimite) >= today).length;
    this.projetsDepasses = this.projects.filter(p => p.datelimite  && new Date(p.datelimite) < today).length;
  });

  this.EmployeService.GetAll().subscribe({
    next: (res) => { this.employes = res.data; },
    error: () => { this.employes = []; }
  });

  this.RapportService.getAllLignesRapports().subscribe({
    next: (res: any) => {
      this.rapportsTotal    = res.meta?.pagination?.total ?? res.data?.length ?? 0;
      this.rapportsParProjet = {};
      this.heuresParProjet   = {};
      (res.data ?? []).forEach((ligne: any) => {
        const projetId = ligne.projet?.id;
        if (!projetId) return;
        this.rapportsParProjet[projetId] = (this.rapportsParProjet[projetId] ?? 0) + 1;
        this.heuresParProjet[projetId]   = (this.heuresParProjet[projetId]   ?? 0) + (ligne.heuresTravaille ?? 0);
      });
    },
    error: (err) => console.error('❌ Erreur rapports total:', err)
  });
}


private _enregistrerSocketListeners() {

  // ── Alertes surveillance ──────────────────────────────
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
        this.cdr.detectChanges();
      });
    })
  );

   // Nouveaux messages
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
        this.cdr.detectChanges();
      });
    })
  );

  // ── Nouvelle demande de congé ─────────────────────────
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

  // ── Nouvelle demande de pause ─────────────────────────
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

  // ── Nettoyage pauses à la sortie ──────────────────────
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
}





   ///////////////////////// song et titre  /////////////////////////////////////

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



  isDepasse(dateStr: string): boolean {
  if (!dateStr) return false;
  const limite = new Date(dateStr);
  limite.setHours(23, 59, 59, 999);
  return limite < new Date();
}

formatDeadline(dateStr: string): string {
  if (!dateStr) return 'Aucune échéance';
  const d = new Date(dateStr);
  const mois = ['Jan','Fév','Mar','Avr','Mai','Jun',
                 'Jul','Aoû','Sep','Oct','Nov','Déc'];
  return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
}

ngOnDestroy() {
  this.subscriptions.forEach(s => s.unsubscribe());
  if (this.titleInterval) clearInterval(this.titleInterval);
}

// ─── Méthode ──────────────────────────────────────────────────────────────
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


chargerDemandesEnAttente() {
  this.CongeService.getConges().subscribe({
    next: (res: any) => {
      this.demandesCongesEnAttente = (res.data ?? []).filter(
        (c: any) => c.statut?.toLowerCase().trim() === 'en attente'
      ).length;
    },
    error: (err) => console.error('❌ Erreur compteur congés:', err)
  });
}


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

//////////////////////////// filtrage //////////////////////////////////////////

get projetsFiltres(): any[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return this.projects.filter(p => {

    // ✅ Recherche par titre ou description
    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      const match = p.titre?.toLowerCase().includes(q) ||
                    p.description?.toLowerCase().includes(q);
      if (!match) return false;
    }

    // ✅ Filtre statut
    if (this.filtreStatut === 'actif') {
      if (this.isDepasse(p.datelimite)) return false;
    } else if (this.filtreStatut === 'cloture') {
      if (!this.isDepasse(p.datelimite)) return false;
    }
    return true;
  });
}

resetFiltres() {
  this.searchQuery    = '';
  this.filtreStatut   = 'tous';
}

get filtresActifs(): boolean {
  return this.searchQuery.trim() !== '' ||
         this.filtreStatut   !== 'tous' 
}



//////////////////////// selection des employés dans le modal ////////////////////////////////////
  updateSelectedCount() {
    this.selectedCount = this.selectedEmployes.length;
  }

  // Vérifie si un employé est sélectionné
  isEmployeeSelected(empId: number): boolean {
    return this.selectedEmployes.includes(empId);
  }

  // Ajoute ou retire un employé
  toggleEmployee(empId: number): void {
    const index = this.selectedEmployes.indexOf(empId);
    if (index === -1) {
      this.selectedEmployes.push(empId);
    } else {
      this.selectedEmployes.splice(index, 1);
    }
    this.selectedCount = this.selectedEmployes.length;
  }


  getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ')
      .map((n: any) => n[0])
      .join('')
      .toUpperCase();
  }

  onClose() {
    this.showModal = false;
    this.titre = '';
    this.description = '';
    this.dateLimite = new Date();
    this.selectedEmployes = [];
    this.updateSelectedCount();
  }


  showDialog(){
    this.showModal = true
  }


  /////////////////////// ajouter projet /////////////////////////////////////////////////

  onSubmit(form: NgForm): void {
  this.formSubmitted = true;
  this.messageError = '';

  if (form.invalid) {
    this.messageError = 'Veuillez remplir tous les champs obligatoires correctement.';
    return;
  }

  if (this.selectedCount === 0) {
    this.messageError = 'Veuillez affecter au moins un employé au projet.';
    return;
  }

  this.isLoading = true;
  const newProject = new Projet('', this.titre, this.description, this.dateLimite);

  this.ProjectsService.addProject(newProject).subscribe({
    next: (res) => {
      const projetId = res?.data?.id;
      if (!projetId) {
        this.messageError = 'Le projet a été créé mais son identifiant est introuvable.';
        this.isLoading = false;
        return;
      }

      const affectations$ = this.selectedEmployes.map((empId: any) =>
        this.AffectationService.affecter(projetId.toString(), empId.toString())
      );

      forkJoin(affectations$).subscribe({
      next: () => {
        this.isLoading = false;
        this._chargerDonnees(); // ✅ au lieu de ngOnInit()
        this.onClose();
         },
        error: (err) => {
          this.isLoading = false;
          this.messageError = `Projet créé, mais l'affectation a échoué : ${err?.error?.message ?? 'erreur inconnue'}.`;
        }
      });
    },
    error: (err) => {
      this.isLoading = false;
      this.messageError = `Échec de la création du projet : ${err?.error?.message ?? 'erreur serveur'}.`;
    }
  });
}




 
//////////////////////////////////////delete projet ////////////////////////////////////////////////////// 
 
onDelete(p: any) {
    console.log('Projet sélectionné pour suppression:', p);
    this.projectToDelete = p;
    this.showDeleteConfirm = true;
  }

  // Annuler
  cancelDelete() {
    this.showDeleteConfirm = false;
    this.projectToDelete = null;
  }

confirmDelete() {
  const project  = this.projectToDelete;
  if (!project) return;

  const docId    = project.documentId;
  const projetId = Number(project.id);

  if (!docId) { console.error('documentId manquant:', project); return; }

  console.log(`🗑️ Suppression projet "${project.titre}" — ID: ${projetId}`);

  // ── Charger affectations + toutes les lignes rapports en parallèle ──
  forkJoin({
    affectations  : this.AffectationService.getAll(),
    lignesRapports: this.RapportService.getAllLignesRapports()
  }).pipe(

    // ── Étape 1 : traiter les rapports intelligemment ─────────────
    switchMap(({ affectations, lignesRapports }) => {
      const toutesLignes: any[] = lignesRapports.data ?? [];

      // Lignes appartenant au projet cible
      const lignesDuProjet = toutesLignes.filter(
        (l: any) => Number(l.projet?.id) === projetId
      );

      // Rapports uniques touchés par ce projet
      const rapportIds = [...new Set(
        lignesDuProjet.map((l: any) => l.rapport?.id).filter(Boolean)
      )] as number[];

      console.log(`📋 Rapports touchés: ${rapportIds.length}`);

      if (rapportIds.length === 0) return of(affectations);

      // Pour chaque rapport : vérifier si il a des lignes d'AUTRES projets
      const ops$ = rapportIds.map((rapportId: number) => {
        const lignesDeceRapport = toutesLignes.filter(
          (l: any) => Number(l.rapport?.id) === rapportId
        );
        const lignesAutresProjets = lignesDeceRapport.filter(
          (l: any) => Number(l.projet?.id) !== projetId
        );
        const lignesACibler = lignesDeceRapport.filter(
          (l: any) => Number(l.projet?.id) === projetId
        );

        // Trouver le documentId du rapport
        const rapportDocId = lignesDeceRapport[0]?.rapport?.documentId
                          ?? lignesDeceRapport[0]?.rapport?.id;

        if (lignesAutresProjets.length === 0) {
          //  Toutes les lignes → ce projet → supprimer le rapport entier
          console.log(`🗂️ Rapport ${rapportId} → suppression complète`);
          return forkJoin(
            lignesACibler.map((l: any) =>
              this.RapportService.deleteLigneRapport(l.documentId || l.id)
            )
          ).pipe(
            switchMap(() => this.RapportService.deleteRapport(rapportDocId))
          );
        } else {
          //  Rapport partagé → supprimer uniquement les lignes du projet cible
          console.log(`🗂️ Rapport ${rapportId} partagé → suppression lignes seulement (${lignesACibler.length})`);
          return forkJoin(
            lignesACibler.map((l: any) =>
              this.RapportService.deleteLigneRapport(l.documentId || l.id)
            )
          );
        }
      });

      return forkJoin(ops$).pipe(switchMap(() => of(affectations)));
    }),

    // ── Étape 2 : supprimer les affectations ──────────────────────
    switchMap((affectations: any) => {
      const anciennes: any[] = (affectations.data ?? []).filter(
        (a: any) => Number(a.projet?.id) === projetId
      );
      console.log(`👥 Affectations à supprimer: ${anciennes.length}`);

      return anciennes.length > 0
        ? forkJoin(anciennes.map((a: any) =>
            this.AffectationService.deleteAffectationByProject(a.documentId || a.id)
          ))
        : of([]);
    }),

    // ── Étape 3 : supprimer le projet ─────────────────────────────
    switchMap(() => this.ProjectsService.deleteProjet(docId))

  ).subscribe({
    next: () => {
      console.log('✅ Projet supprimé avec succès');
      this._chargerDonnees();
      this.cancelDelete();
    },
    error: (err) => {
      console.error('❌ Erreur suppression:', err);
      this.cancelDelete();
    }
  });
}

/////////// view rapport /////////////////////////////////////////////////////////////////

// ─── Ouvrir le modal rapports ─────────────────────────────────────────────
onViewReports(project: any) {
  this.selectedProjetRapports = project;
  this.displayRapportsModal   = true;
  this.loadingRapports        = true;
  this.filtreEmployeRapport   = '';
  this.filtreDateDebut        = '';
  this.filtreDateFin          = '';

  this.RapportService.getAllLignesRapports().subscribe({
    next: (res: any) => {
      //  Filtrer uniquement les lignes de ce projet
      this.lignesRapportProjet = (res.data ?? []).filter(
        (l: any) => l.projet?.id === project.id
      );
      this.appliquerFiltresRapport();
      this.loadingRapports = false;
    },
    error: (err) => {
      console.error('❌ Erreur rapports projet:', err);
      this.loadingRapports = false;
    }
  });
}

closeRapportsModal() {
  this.displayRapportsModal   = false;
  this.selectedProjetRapports = null;
  this.lignesRapportProjet    = [];
  this.lignesFiltrees         = [];
}

closeRapportsOnOverlay(event: any) {
  if (event.target.classList.contains('modal-overlay')) {
    this.closeRapportsModal();
  }
}

// ─── Filtrage ─────────────────────────────────────────────────────────────
appliquerFiltresRapport() {
  let lignes = [...this.lignesRapportProjet];

  //  Filtre par employé
  if (this.filtreEmployeRapport) {
    lignes = lignes.filter(
      (l: any) => l.rapport?.journee?.employe?.id == this.filtreEmployeRapport
    );
  }

  //  Filtre par date début
  if (this.filtreDateDebut) {
    const debut = new Date(this.filtreDateDebut);
    debut.setHours(0, 0, 0, 0);
    lignes = lignes.filter(
      (l: any) => new Date(l.rapport?.DateRapport ?? l.createdAt) >= debut
    );
  }

  //  Filtre par date fin
  if (this.filtreDateFin) {
    const fin = new Date(this.filtreDateFin);
    fin.setHours(23, 59, 59, 999);
    lignes = lignes.filter(
      (l: any) => new Date(l.rapport?.DateRapport ?? l.createdAt) <= fin
    );
  }

  this.lignesFiltrees = lignes;
}

resetFiltresRapport() {
  this.filtreEmployeRapport = '';
  this.filtreDateDebut      = '';
  this.filtreDateFin        = '';
  this.appliquerFiltresRapport();
}

// ─── Helpers ──────────────────────────────────────────────────────────────
getTotalHeuresLignes(): number {
  return this.lignesFiltrees.reduce(
    (acc, l) => acc + (l.heuresTravaille ?? 0), 0
  );
}

getEmployesDistincts(): any[] {
  const map: { [id: number]: any } = {};
  this.lignesRapportProjet.forEach((l: any) => {
    const emp = l.rapport?.journee?.employe;
    if (emp?.id) map[emp.id] = emp;
  });
  return Object.values(map);
}

formatDate(dateStr: string): string {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  const mois = ['Jan','Fév','Mar','Avr','Mai','Jun',
                 'Jul','Aoû','Sep','Oct','Nov','Déc'];
  return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
}

  /////////////////////////////////////////edit projet //////////////////////////////////////////////////

closeEditDialog() {
    this.displayEditModal = false;
    this.message = '';
  }

  closeEditDialogOnOverlay(event: MouseEvent): void {
    const target = event.target as HTMLElement;

    if (target.classList.contains('modal-overlay')) {
      this.closeEditDialog();
    }
  }

 // ===== OUVRIR MODAL EDIT =====
onEditProject(project: any): void {
  this.selectedProject = { ...project };

  if (this.selectedProject.datelimite) {
    this.selectedProject.datelimite = new Date(this.selectedProject.datelimite)
      .toISOString().split('T')[0];
  }

  //  Réinitialiser avant chargement
  this.editSelectedEmployes = [];
  this.editSelectedCount    = 0;
  this.displayEditModal     = true;

  //  Recharger les affectations fraîches pour ce projet spécifiquement
  this.AffectationService.getAll().subscribe({
    next: (res: any) => {
      const toutes = res.data ?? [];

      //  Filtrer par project.id
      const affectationsProjet = toutes.filter(
        (a: any) => a.projet?.id === project.id
      );

      console.log('Affectations du projet:', affectationsProjet);

      //  Extraire les IDs employés affectés
      this.editSelectedEmployes = affectationsProjet
        .map((a: any) => a.employe?.id)
        .filter((id: any) => !!id);

      this.editSelectedCount = this.editSelectedEmployes.length;

      console.log('Employés pré-sélectionnés:', this.editSelectedEmployes);
    },
    error: (err) => console.error('❌ Erreur chargement affectations:', err)
  });
}

// ===== GESTION SÉLECTION EMPLOYÉS (ÉDITION) =====
isEditEmployeeSelected(id: any): boolean {
  return this.editSelectedEmployes.includes(id);
}

toggleEditEmployee(id: any): void {
  const index = this.editSelectedEmployes.indexOf(id);
  if (index === -1) {
    this.editSelectedEmployes.push(id);
  } else {
    this.editSelectedEmployes.splice(index, 1);
  }
  this.editSelectedCount = this.editSelectedEmployes.length;
}

// ===== MISE À JOUR FINALE =====
updateProject(): void {
  if (!this.selectedProject || this.editSelectedCount === 0) return;

  const docId = this.selectedProject.documentId;
  const projetId = this.selectedProject.id;

  console.log('=== projetId ===', projetId);
  console.log('=== toutes affectations ===', this.affectations);
  console.log('=== exemple a.projet ===', this.affectations[0]?.projet);

  const updateData = {
    titre: this.selectedProject.titre,
    description: this.selectedProject.description,
    datelimite: this.selectedProject.datelimite
  };

  this.ProjectsService.updateProject(docId, updateData).subscribe({
    next: () => {

      // Recharger les affectations fraîches avec populate avant de filtrer
      this.AffectationService.getAll().subscribe({
        next: (res) => {
          const affectationsFraiches = res.data;

          const anciennes = affectationsFraiches.filter(
            (a: any) => a.projet?.id === projetId
          );

          console.log('=== anciennes affectations trouvées ===', anciennes);

          const deleteRequests = anciennes.map((a: any) =>
            this.AffectationService.deleteAffectationByProject(a.documentId || a.id)
          );

          const suppressionProcess = deleteRequests.length > 0
            ? forkJoin(deleteRequests)
            : of([]);

          suppressionProcess.pipe(
            switchMap(() => {
              const nouvellesRequests = this.editSelectedEmployes.map((empId: any) =>
                this.AffectationService.affecter(projetId.toString(), empId.toString())
              );
              return nouvellesRequests.length > 0 ? forkJoin(nouvellesRequests) : of([]);
            })
          ).subscribe({
            next: () => {
              this._chargerDonnees(); 
              this.closeEditDialog();
              console.log('Projet et affectations mis à jour avec succès');
            },
            error: (err) => console.error('Erreur affectations:', err)
          });
        },
        error: (err) => console.error('Erreur rechargement affectations:', err)
      });
    },
    error: (err) => console.error('Erreur mise à jour projet:', err)
  });
}

 
}
