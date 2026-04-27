import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { EmployeService } from '../../Services/employe';
import { CardEmp } from '../../shared/components/card-emp/card-emp';
import { catchError, switchMap } from 'rxjs/operators';
import { EMPTY, forkJoin, of, Subscription } from 'rxjs';
import { MailService } from '../../mail-service';
import { Employe } from '../../Models/Employe';
import { Affectation } from '../../Services/affectation';
import { SocketService } from '../../Services2/socket-service';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { CalendrierPresence } from '../../calendrier-presence/calendrier-presence';
import { CongesService } from '../../Services/conges';
import { Pause } from '../../Services2/pause';
import { Alertes } from '../../Services2/alertes';
import { MessageService } from '../../Services2/message';
import { Settings } from '../../settings';


@Component({
  selector: 'app-employes',
  imports: [CommonModule, FormsModule, HttpClientModule, CardEmp, CustomNotification,
    CalendrierPresence
  ],
  templateUrl: './employes.html',
  styleUrl: './employes.css',
})
export class Employes {

  user: any = {};
  displayModal: boolean = false;
  message: string = '';

  localisation: string = '';
  department: string = '';
  nomComplet: string = '';
  position: string = '';
  email: string = '';
  phone: string = '';
  newEmployeData: any = {};
  affectations: any;

  displayEditModal = false;
  selectedEmployee: any = {};

  searchTerm: string = '';
  selectedDept: string = '';
  allEmployes: any[] = [];
  employes: any[] = [];
  soldesConges: any[] = [];
  soldesPauses: any[] = [];

  idemploye: string = '';
  ARTtId: string = '';
  docId: string = '';

  showDeleteConfirm: boolean = false;
  employeToDelete: Employe | null = null;
  showAffecteWarning: boolean = false;
  projetsAffectes: any[] = [];

  showCalendrier = false;
  employeSelectionne: any = null;
  demandesCongesEnAttente: number = 0;
  demandesPausesEnAttente: number = 0;

  toutesLesPauses: any[] = [];
  pausesEnAttente: any[] = [];

  private titleInterval: any;
  private alertSub!: Subscription;
  private subscriptions: Subscription[] = [];

  viewMode: 'cards' | 'table' = 'table';

  sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;
  isDarkMode = false;

  alertesNonLuesCount: number = 0;
  messagesNonLuesCount: number = 0;
  messages: any[] = [];
  alertes: any[] = [];

  settings: any;
  chatOpen: boolean = false;
  chatEmployeId: number | null = null;
  chatEmployeNom: string = '';
  chatMessages: any[] = [];
  chatNewMessage: string = '';
  chatLoading: boolean = false;
  chatSending: boolean = false;


  constructor(
    private settingsService: Settings,
    private messageService: MessageService,
    private AlerteService: Alertes,
    private PauseService: Pause,
    private CongeService: CongesService,
    private socketService: SocketService,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef,
    private Affectation: Affectation,
    private MailService: MailService,
    private router: Router,
    private employeService: EmployeService,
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

  ToDashbord() { this.router.navigate(['/admin/dashboard']); }
  ToConges() { this.router.navigate(['/admin/conges']); }
  toPauses() { this.router.navigate(['/admin/pauses']); }
  toProjets() { this.router.navigate(['/admin/projets']); }
  toNotifications() { this.router.navigate(['/admin/notifications']); }
  toSurveillance() { this.router.navigate(['/admin/surveillance']); }
  toSettings() { this.router.navigate(['/admin/settings']); }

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

  @ViewChild('notif') notification!: CustomNotification;

  ngOnInit() {
    this.isReady = true;
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadThemePreference();

    const userData = localStorage.getItem('user');
    this.user = userData ? JSON.parse(userData) : null;
    if (!this.user) { this.router.navigate(['/login']); return; }

    this.loadEmployes();
    this.chargerDemandesEnAttente();
    this.chargerDemandesPausesEnAttente();
    this.chargerNotifications();

    this.settingsService.getSettings().subscribe({
      next: (res: any) => {
        const data = Array.isArray(res?.data) ? res.data[0] : (res?.data ?? res);
        this.settings = data || this.settings;
        this._enregistrerSocketListeners();
      },
      error: () => this._enregistrerSocketListeners()
    });
  }

  private _enregistrerSocketListeners() {

    this.subscriptions.push(
      this.socketService.onNouvelleAlerte().subscribe((data: any) => {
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

    this.subscriptions.push(
      this.socketService.listenToNotifications('nouvelle_message').subscribe((data: any) => {
        this.ngZone.run(() => {
          const senderName = data?.employeNom ?? data?.expediteurNom ?? 'Employé';
          this.messagesNonLuesCount++;

          const chatConcerne =
            this.chatOpen &&
            this.chatEmployeId !== null &&
            (
              Number(data?.expediteurId) === Number(this.chatEmployeId) ||
              (
                Number(data?.expediteurId) === Number(this.user?.id) &&
                Number(data?.destinataireId) === Number(this.chatEmployeId)
              )
            );

          if (chatConcerne) {
            const dejaPresent = data?.destinataireMessageId &&
              this.chatMessages.some((m: any) => m.id === data.destinataireMessageId);

            if (!dejaPresent && Number(data?.expediteurId) !== Number(this.user?.id)) {
              this.chatMessages.push({
                contenu  : data?.contenu ?? '',
                sent     : false,
                estLu    : false,
                createdAt: new Date().toISOString(),
                id       : data?.destinataireMessageId ?? Date.now()
              });

              if (data?.destinataireMessageId) {
                this.messageService.setLu(data.destinataireMessageId).subscribe();
              }

              this.scrollChatToBottom();
            }
          }

          if (this.settings?.notifMessages !== false) {
            this.playNotificationSound();
            this.flashTitle(`Nouveau message de ${senderName}`);
            this.notification?.show(
              'Nouveau Message reçu',
              `De ${senderName} : "${data.sujet}"`
            );
          }
          this.cdr.detectChanges();
        });
      })
    );

    this.subscriptions.push(
      this.socketService.onNettoyagePauses().subscribe((data: any) => {
        this.ngZone.run(() => {
          const idSortie = data.employeId;
          const journeeId = data.journeeId;
          const appartientEmploye = (pause: any) =>
            (journeeId ? pause.journee?.id === journeeId : false) ||
            Number(pause.journee?.employe?.id) === Number(idSortie) ||
            pause.journee?.employe?.documentId === idSortie;
          this.pausesEnAttente = this.pausesEnAttente.filter((p: any) => !appartientEmploye(p));
          this.toutesLesPauses = this.toutesLesPauses.filter((p: any) => !appartientEmploye(p));
          this.demandesPausesEnAttente = this.pausesEnAttente.length;
          this.cdr.detectChanges();
        });
      })
    );

    this.subscriptions.push(
      this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data: any) => {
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

    this.subscriptions.push(
      this.socketService.listenToNotifications('nouvelle_demande_pause').subscribe((data: any) => {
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

    this.subscriptions.push(
      this.socketService.listenToNotifications('pause_rapide_debut').subscribe((data: any) => {
        this.ngZone.run(() => {
          const emp = this.allEmployes.find((e: any) => Number(e.id) === Number(data.employeId));
          if (emp) { emp.statut = 'En pause'; this.filterEmployes(); this.cdr.detectChanges(); }
        });
      })
    );

    this.subscriptions.push(
      this.socketService.listenToNotifications('pause_approuvee').subscribe((data: any) => {
        this.ngZone.run(() => {
          const emp = this.allEmployes.find((e: any) => Number(e.id) === Number(data.employeId));
          if (emp) { emp.statut = 'En pause'; this.filterEmployes(); this.cdr.detectChanges(); }
        });
      })
    );

    this.subscriptions.push(
      this.socketService.listenToNotifications('pause_fin').subscribe((data: any) => {
        this.ngZone.run(() => {
          const emp = this.allEmployes.find((e: any) => Number(e.id) === Number(data.employeId));
          if (emp) { emp.statut = 'Actif'; this.filterEmployes(); this.cdr.detectChanges(); }
        });
      })
    );

    this.subscriptions.push(
      this.socketService.listenToNotifications('pause_refusee').subscribe((data: any) => {
        this.ngZone.run(() => {
          const emp = this.allEmployes.find((e: any) => Number(e.id) === Number(data.employeId));
          if (emp && emp.statut === 'En pause') {
            emp.statut = 'Actif'; this.filterEmployes(); this.cdr.detectChanges();
          }
        });
      })
    );
  }

  ngOnDestroy() {
    this.subscriptions.forEach(s => s.unsubscribe());
    if (this.titleInterval) clearInterval(this.titleInterval);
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

  chargerDemandesPausesEnAttente() {
    const raisonsPredefinies = [
      'toilettes', 'pause café', 'pause déjeuner', 'pause prière', 'pause cigarette'
    ];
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
      error: (err: any) => console.error('❌ Pauses:', err)
    });
  }

  getPauseEnAttenteCount(): number {
    return this.demandesPausesEnAttente;
  }

  // ✅ FIX: GetAll() → getAll() + type explicite sur le callback
  loadEmployes(): void {
    this.employeService.GetAll().subscribe((res: any) => {
      this.allEmployes = res.data;
      this.employes = [...this.allEmployes];
      this.filterEmployes();
      console.log('Nouveau total des employés:', this.employes.length);
    });

    this.employeService.getSoldes().subscribe((res: any) => {
      this.soldesConges = res.data;
      console.log('Nouveau total des soldes congés :', this.soldesConges.length);
    });

    this.Affectation.getAll().subscribe((res: any) => {
      this.affectations = res.data;
      console.log('Nouveau total des affectations:', this.affectations.length);
    });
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
        const osc = ctx.createOscillator();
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

      tone(523, 0, 0.12, 0.4);
      tone(659, 0.05, 0.10, 0.35);
      tone(784, 0.10, 0.08, 0.3);

    } catch (e) {
      console.warn('Son non disponible', e);
    }
  }

  chargerDemandesEnAttente() {
    this.CongeService.getConges().subscribe({
      next: (res: any) => {
        this.demandesCongesEnAttente = (res.data ?? []).filter(
          (c: any) => c.statut?.trim() === 'En attente'
        ).length;
      },
      error: (err: any) => console.error('❌ Erreur compteur congés:', err)
    });
  }

  filterEmployes(): void {
    const term = this.searchTerm.toLowerCase().trim();
    const dept = this.selectedDept;

    this.employes = this.allEmployes.filter((emp: any) => {
      const fullName = `${emp.nomComplet ?? ''}`.toLowerCase();
      const matchSearch = !term || fullName.includes(term);
      const matchDept = !dept || emp.departement === dept;
      return matchSearch && matchDept;
    });
  }

  getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ')
      .map((n: any) => n[0])
      .join('')
      .toUpperCase();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.selectedDept = '';
    this.employes = [...this.allEmployes];
  }

  showDialog() { this.displayModal = true; }

  closeDialog() {
    this.displayModal = false;
    this.resetForm();
  }

  closeDialogOnOverlay(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closeDialog();
    }
  }

  resetForm() {
    this.nomComplet = '';
    this.email = '';
    this.phone = '';
    this.position = '';
    this.department = '';
    this.localisation = '';
    this.message = '';
  }

  private generateSecureSuffix(length: number = 4): string {
    const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += characters.charAt(Math.floor(Math.random() * characters.length));
    }
    return result;
  }

  saveEmployee() {
    if (!this.nomComplet || !this.email || !this.phone) {
      this.message = "Veuillez remplir tous les champs obligatoires.";
      return;
    }

    // ✅ FIX: vérifier que compte existe avant d'accéder à .email
    const emailExists = this.employes.some((e: any) => e.compte?.email === this.email);
    const phoneExists = this.employes.some((e: any) => e.phone === this.phone);

    if (emailExists) {
      this.message = "Cet email est déjà utilisé par un autre compte.";
      return;
    }

    if (phoneExists) {
      this.message = "Ce numéro de téléphone est déjà enregistré.";
      return;
    }

    this.message = "";

    const phoneSuffix = this.phone.slice(-4);
    const randomKey = this.generateSecureSuffix(4);
    const generatedPassword = `${phoneSuffix}@iowatch${randomKey}`;

    // ✅ FIX: username unique basé sur nomComplet + timestamp pour éviter les doublons
    const username = this.nomComplet.replace(/\s/g, '').toLowerCase() + Date.now();

    const userPayload = {
      username,
      email: this.email,
      password: generatedPassword,
      blocked: false,
      confirmed: true,
      role: 1,
      fonction: 'Employe'
    };

    const soldeCongePayload = {
      paye: 18,
      maladie: 6,
      sans_solde: 'illimité'
    };

    let employeCreatedId: number;

    this.employeService.createUser(userPayload).pipe(
      switchMap((userCreated: any) => {
        console.log('✅ Utilisateur créé, ID:', userCreated.user?.id ?? userCreated.id);

        // ✅ FIX: Strapi register retourne { jwt, user } — extraire l'id correctement
        const userId = userCreated.user?.id ?? userCreated.id;

        this.newEmployeData = {
          nomComplet: this.nomComplet,
          departement: this.department,
          localisation: this.localisation,
          poste: this.position,
          statut: 'Inactif',
          phone: this.phone,
        };
        return this.employeService.addEmploye(this.newEmployeData, userId);
      }),

      switchMap((employeRes: any) => {
        employeCreatedId = employeRes?.data?.id;
        console.log('Employe cree ID:', employeCreatedId);

        if (!employeCreatedId) {
          throw new Error("Creation de l'employe echouee : identifiant manquant.");
        }
        return this.employeService.createSoldeInitial(employeCreatedId, soldeCongePayload);
      }),

      catchError((err: any) => {
        console.error('Erreur creation:', err);
        if (err.error?.error) {
          console.error('Detail Strapi:', err.error.error.message);
          this.message = err.error.error.message ?? "Erreur lors de la creation.";
        } else {
          this.message = err?.message ?? "Erreur lors de la creation.";
        }
        return EMPTY;
      })

    ).subscribe({
      next: () => {
        console.log('✅ Processus complet : Utilisateur + Employé + Soldes créés');
        this.MailService.sendAccountEmail(this.email, this.nomComplet, generatedPassword);
        this.loadEmployes();
        this.closeDialog();
      }
    });
  }

  onEditEmployee(emp: any) {
    this.selectedEmployee = { ...emp }; // ✅ copie pour éviter mutation directe
    this.displayEditModal = true;
  }

  updateEmployee() {
    const id = this.selectedEmployee.documentId;
    const updateData = {
      nomComplet: this.selectedEmployee.nomComplet,
      phone: this.selectedEmployee.phone,
      poste: this.selectedEmployee.poste,
      departement: this.selectedEmployee.departement,
      localisation: this.selectedEmployee.localisation
    };

    this.employeService.updateEmploye(id, updateData).subscribe({
      next: () => {
        this.loadEmployes();
        this.closeEditDialog();
      },
      error: (err: any) => {
        this.message = "Erreur lors de la mise à jour.";
        console.error('❌ Update error:', err);
      }
    });
  }

  closeEditDialog() {
    this.displayEditModal = false;
    this.message = '';
  }

  closeEditDialogOnOverlay(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closeEditDialog();
    }
  }

  onViewCalendar(emp: any) {
    this.employeSelectionne = emp;
    this.showCalendrier = true;
  }

  closeCalendrier(event: any) {
    if (event.target.classList.contains('cal-overlay')) {
      this.showCalendrier = false;
    }
  }

  onDeleteEmployee(emp: any): void {
    const affectations = this.affectations || [];

    const affectationsEmploye = affectations.filter(
      (a: any) => a.employe?.id === emp.id
    );

    if (affectationsEmploye.length > 0) {
      this.projetsAffectes = affectationsEmploye
        .map((a: any) => a.projet)
        .filter((p: any) => p !== null && p !== undefined);
      this.showAffecteWarning = true;
      return;
    }

    this.employeToDelete = emp;
    this.showDeleteConfirm = true;
  }

  cancelDelete() {
    this.showDeleteConfirm = false;
    this.employeToDelete = null;
  }

  confirmDelete() {
    if (!this.employeToDelete) return;

    const employe = this.employes.find((emp: any) => emp.id === this.employeToDelete?.id);

    if (!employe) {
      console.error("Employé introuvable");
      return;
    }

    const docId = employe.documentId;
    const userId = employe.compte?.id;
    const soldeCongeId = employe.type_conge?.documentId;

    console.log(`Suppression — Employé: ${docId}, User: ${userId}, Solde: ${soldeCongeId}`);

    this.employeService.deleteEmploye(docId).pipe(
      switchMap(() => userId ? this.employeService.deleteUser(userId) : of(null)),
      switchMap(() => soldeCongeId ? this.employeService.deleteSolde(soldeCongeId) : of(null)),
      catchError((err: any) => {
        console.error("❌ Erreur suppression:", err);
        return of(null);
      })
    ).subscribe({
      next: () => {
        console.log('✅ Suppression totale réussie');
        this.loadEmployes();
        this.cancelDelete();
      }
    });
  }

  ouvrirChatEmploye(emp: any): void {
    this.chatEmployeId = Number(emp?.compte?.id ?? emp?.id ?? null);
    this.chatEmployeNom = emp?.nomComplet ?? emp?.compte?.username ?? 'Employé';

    if (!this.chatEmployeId) return;

    this.chatOpen = true;
    this.chargerConversationChat();
  }

  fermerChat(): void {
    this.chatOpen = false;
    this.chatEmployeId = null;
    this.chatEmployeNom = '';
    this.chatMessages = [];
    this.chatNewMessage = '';
    this.chatLoading = false;
    this.chatSending = false;
  }

  chargerConversationChat(): void {
    if (!this.chatEmployeId || !this.user?.id) return;
    this.chatLoading = true;

    const sent$ = this.messageService.getConversation(this.user.id, this.chatEmployeId);
    const recv$ = this.messageService.getConversation(this.chatEmployeId, this.user.id);

    forkJoin([sent$, recv$]).subscribe({
      next: ([sentRes, recvRes]: any) => {
        const sent = (sentRes.data ?? []).map((dm: any) => ({
          contenu  : dm.message?.contenu ?? '',
          sent     : true,
          estLu    : dm.estLu ?? false,
          createdAt: dm.createdAt,
          id       : dm.documentId ?? dm.id
        }));

        const recv = (recvRes.data ?? []).map((dm: any) => ({
          contenu  : dm.message?.contenu ?? '',
          sent     : false,
          estLu    : dm.estLu ?? false,
          createdAt: dm.createdAt,
          id       : dm.documentId ?? dm.id
        }));

        (recvRes.data ?? [])
          .filter((dm: any) => !dm.estLu)
          .forEach((dm: any) => this.messageService.setLu(dm.documentId ?? dm.id).subscribe());

        this.chatMessages = [...sent, ...recv].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );

        this.chatLoading = false;
        this.scrollChatToBottom();
        this.cdr.detectChanges();
      },
      error: () => { this.chatLoading = false; }
    });
  }

  envoyerChatMessage(): void {
    const contenu = this.chatNewMessage.trim();
    if (!contenu || this.chatSending || !this.chatEmployeId) return;
    this.chatSending = true;

    const payload = {
      sujet    : 'Chat',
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
            this.chatMessages.push({
              contenu,
              sent     : true,
              estLu    : false,
              createdAt: new Date().toISOString(),
              id       : dmRes.data?.documentId ?? dmRes.data?.id
            });

            this.socketService.emitNotification('nouvelle_message', {
              expediteurId         : this.user?.id,
              destinataireId       : this.chatEmployeId,
              destinataireMessageId: dmRes.data?.documentId ?? dmRes.data?.id,
              contenu,
              sujet                : 'Chat',
              employeNom           : this.chatEmployeNom,
              expediteurNom        : this.user?.username
            });

            this.chatNewMessage = '';
            this.chatSending = false;
            this.scrollChatToBottom();
            this.cdr.detectChanges();
          },
          error: () => { this.chatSending = false; }
        });
      },
      error: () => { this.chatSending = false; }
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
      document.getElementById('admin-employes-chat-end')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  formatChatTime(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  }

  shouldShowChatDate(index: number): boolean {
    if (index === 0) return true;
    return new Date(this.chatMessages[index].createdAt).toDateString() !==
           new Date(this.chatMessages[index - 1].createdAt).toDateString();
  }

  formatChatDate(dateStr: string): string {
    const d = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return "Aujourd'hui";
    if (d.toDateString() === yesterday.toDateString()) return 'Hier';
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }

  handleEmployeeAction(action: string, emp: any) {
    switch (action) {
      case 'edit': this.onEditEmployee(emp); break;
      case 'calendar': this.onViewCalendar(emp); break;
      case 'chat': this.ouvrirChatEmploye(emp); break;
      case 'delete': this.onDeleteEmployee(emp); break;
    }
  }
}

