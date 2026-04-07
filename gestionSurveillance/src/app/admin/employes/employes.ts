import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { EmployeService } from '../../Services/employe';
import { CardEmp } from '../../shared/components/card-emp/card-emp';
import { catchError, switchMap } from 'rxjs/operators';
import { of, Subscription } from 'rxjs';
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


@Component({
  selector: 'app-employes',
  imports: [CommonModule, FormsModule, HttpClientModule, CardEmp,CustomNotification,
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
  affectations:any;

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

  // ✅ Listes pour le nettoyage socket au pointage sortie
  toutesLesPauses: any[] = [];
  pausesEnAttente: any[] = [];

  private titleInterval: any;
  private alertSub!: Subscription;
  private subscriptions: Subscription[] = [];

  viewMode: 'cards' | 'table' = 'table';

 sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;

  alertesNonLuesCount: number = 0;
  messagesNonLuesCount: number = 0
  messages: any[] = [];
  alertes: any[] = [];


  constructor(private messageService: MessageService,
    private AlerteService:Alertes,
    private PauseService:Pause,
    private CongeService:CongesService,
    private socketService: SocketService,
      private ngZone: NgZone,
      private cdr: ChangeDetectorRef,
    private Affectation : Affectation,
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
  toSurveillance(){ this.router.navigate(['/admin/surveillance']);}

  /////////////////log out //////////////////////////////////////////////////////////////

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

  ////////////////////ngOnInit/////////////////////////////////////////////////////////////////////
    @ViewChild('notif') notification!: CustomNotification
  ngOnInit() {
    this.isReady = true;
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }
      this.loadEmployes();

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

       this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
        // NgZone.run() force Angular à exécuter la mise à jour dans sa zone
        // (les callbacks Socket.IO s'exécutent hors zone par défaut)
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

        // ✅ Pause rapide démarrée → statut "En pause" en temps réel
        this.subscriptions.push(
          this.socketService.listenToNotifications('pause_rapide_debut').subscribe((data) => {
            this.ngZone.run(() => {
              const emp = this.allEmployes.find(e => Number(e.id) === Number(data.employeId));
              if (emp) {
                emp.statut = 'En pause';
                this.filterEmployes();
                this.cdr.detectChanges();
              }
            });
          })
        );

        // ✅ Pause approuvée (Autre raison) → statut "En pause" en temps réel
        this.subscriptions.push(
          this.socketService.listenToNotifications('pause_approuvee').subscribe((data) => {
            this.ngZone.run(() => {
              const emp = this.allEmployes.find(e => Number(e.id) === Number(data.employeId));
              if (emp) {
                emp.statut = 'En pause';
                this.filterEmployes();
                this.cdr.detectChanges();
              }
            });
          })
        );

        // ✅ Pause terminée → statut "Actif" en temps réel
        this.subscriptions.push(
          this.socketService.listenToNotifications('pause_fin').subscribe((data) => {
            this.ngZone.run(() => {
              const emp = this.allEmployes.find(e => Number(e.id) === Number(data.employeId));
              if (emp) {
                emp.statut = 'Actif';
                this.filterEmployes();
                this.cdr.detectChanges();
              }
            });
          })
        );

        // ✅ Pause refusée → statut reste "Actif" (annuler le En attente visuel si affiché)
        this.subscriptions.push(
          this.socketService.listenToNotifications('pause_refusee').subscribe((data) => {
            this.ngZone.run(() => {
              const emp = this.allEmployes.find(e => Number(e.id) === Number(data.employeId));
              if (emp && emp.statut === 'En pause') {
                emp.statut = 'Actif';
                this.filterEmployes();
                this.cdr.detectChanges();
              }
            });
          })
        );

        this.chargerDemandesEnAttente();
        this.chargerDemandesPausesEnAttente();
        this.chargerNotifications();
    }
  }


  ngOnDestroy() {
    // ⚠️ Très important pour éviter les fuites de mémoire
    if (this.alertSub) this.alertSub.unsubscribe();
  }

  // ─── Méthode ──────────────────────────────────────────────────────────────
  
  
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


  // Modifier loadEmployes — resynchroniser allEmployes aussi
  loadEmployes(): void {
    this.employeService.GetAll().subscribe((res) => {
      this.allEmployes = res.data;
      this.employes = [...this.allEmployes];
      this.filterEmployes(); // réappliquer les filtres en cours
      console.log('Nouveau total des employés:', this.employes.length);
    });

    this.employeService.getSoldes().subscribe((res) => {
      this.soldesConges = res.data;
      console.log('Nouveau total des soldes congés :', this.soldesConges.length);
    });

    this.Affectation.getAll().subscribe((res) => {
      this.affectations = res.data;
      console.log('Nouveau total des affectations:', this.affectations.length);
    });
      this.chargerDemandesEnAttente();
      this.chargerDemandesPausesEnAttente();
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

  //////////////////////////// Méthode de filtrage////////////////////////////////
  filterEmployes(): void {
    const term = this.searchTerm.toLowerCase().trim();
    const dept = this.selectedDept;

    this.employes = this.allEmployes.filter(emp => {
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

  // (optionnel) reset complet
  resetFilters(): void {
    this.searchTerm = '';
    this.selectedDept = '';
    this.employes = [...this.allEmployes];
  }

  /////////////////dialogue d'ajout///////////////////////////////////////////////////////

  showDialog() {
    this.displayModal = true;
  }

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

    const emailExists = this.employes.some((e: any) => e.compte.email === this.email);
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

    const userPayload = {
      username: this.nomComplet.replace(/\s/g, '').toLowerCase(),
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
      switchMap((userCreated) => {
        console.log('Utilisateur créé, ID:', userCreated.id);
        this.newEmployeData = {
          nomComplet: this.nomComplet,
          departement: this.department,
          localisation: this.localisation,
          poste: this.position,
          statut: 'Inactif',
          phone: this.phone,
        };
        return this.employeService.addEmploye(this.newEmployeData, userCreated.id);
      }),

      switchMap((employeRes) => {
        employeCreatedId = employeRes?.data?.id;
        console.log('Employé créé ID:', employeCreatedId, '— création du solde congé...');

        if (!employeCreatedId) {
          console.warn('ID employé manquant, solde ignoré');
          return of(null);
        }
        return this.employeService.createSoldeInitial(employeCreatedId, soldeCongePayload);
      }),

    ).subscribe({
      next: () => {
        console.log('Processus complet : Utilisateur + Employé + Soldes créés ( congés + pauses ) ');
        this.MailService.sendAccountEmail(this.email, this.nomComplet, generatedPassword);
        this.loadEmployes();
        this.closeDialog();
      },
      error: (err) => {
        console.error('Erreur création employé:', err);
        if (err.error?.error) {
          console.error('Détail Strapi:', err.error.error.message);
        }
      }
    });
  }

  //////////////dialogue de modification //////////////////////////////////////////////////

  onEditEmployee(emp: any) {
    this.selectedEmployee = emp;
    this.displayEditModal = true;
    console.log(this.selectedEmployee)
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
        this.loadEmployes(); // Recharger la liste
        this.closeEditDialog();
      },
      error: (err) => {
        this.message = "Erreur lors de la mise à jour.";
      }
    });
  }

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

  //////////////////calendrier de l'employe /////////////////////////////////////////////////

onViewCalendar(emp: any) {
  this.employeSelectionne = emp;
  this.showCalendrier = true;
}

closeCalendrier(event: any) {
  if (event.target.classList.contains('cal-overlay')) {
    this.showCalendrier = false;
  }
}


  ////////////////delete employe dialogue /////////////////////////////////////////////////

  onDeleteEmployee(emp: any): void {
  const affectations = this.affectations || [];
  
  const affectationsEmploye = affectations.filter(
    (a: any) => a.employe?.id === emp.id
  );

  console.log('=== emp.id ===', emp.id);
  console.log('=== affectations de cet employé ===', affectationsEmploye);

  if (affectationsEmploye.length > 0) {
    this.projetsAffectes = affectationsEmploye
      .map((a: any) => a.projet)
      .filter((p: any) => p !== null && p !== undefined);

    console.log('=== projets affectés ===', this.projetsAffectes);
    this.showAffecteWarning = true;
    return;
  }

  this.employeToDelete = emp;
  this.showDeleteConfirm = true;
}

  // Annuler
  cancelDelete() {
    this.showDeleteConfirm = false;
    this.employeToDelete = null;
  }


  confirmDelete() {
    if (!this.employeToDelete) return;

    const employe = this.employes.find(emp => emp.id === this.employeToDelete?.id);
    const soldeConges = this.soldesConges.find(s => s.employe?.id === this.employeToDelete?.id);
    const soldePause = this.soldesPauses.find(s => s.employe?.id === this.employeToDelete?.id);

    if (!employe) {
      console.error("Employé introuvable");
      return;
    }


    console.log("Employé trouvé:", employe);
    console.log("Solde congés associé:", soldeConges);
    console.log("Solde pauses associé:", soldePause);
    console.log("Démarrage de la suppression pour l'employé ID:", employe);
    console.log("Démarrage de la suppression pour le solde ID:", this.employeToDelete);


    const docId = employe.documentId;
    const userId = employe.compte?.id;
    const soldeCongeId = employe.type_conge?.documentId;
    const soldePauseId = employe.soldes_pause?.documentId;

    console.log(`Démarrage suppression - Employé: ${docId}, User: ${userId}, Solde Congés: ${soldeCongeId}, Solde Pauses: ${soldePauseId}`);

    this.employeService.deleteEmploye(docId).pipe(
      switchMap(() => {
        // Si on a un utilisateur, on le supprime, sinon on passe à la suite
        return userId ? this.employeService.deleteUser(userId) : of(null);
      }),
      switchMap(() => {
        return soldeCongeId ? this.employeService.deleteSolde(soldeCongeId) : of(null);
      }),

      catchError(err => {
        console.error("Erreur dans la chaîne de suppression:", err);
        return of(null);
      })
    ).subscribe({
      next: () => {
        console.log('Suppression totale réussie');
        this.loadEmployes();
        this.cancelDelete();
      }
    });
  }

  //////////////////////select des actions /////////////////////////////////////////////////
 
  handleEmployeeAction(action: string, emp: any) {
    switch (action) {
      case 'edit':
        this.onEditEmployee(emp);
        break;
      case 'calendar':
        this.onViewCalendar(emp);
        break;
      case 'delete':
        this.onDeleteEmployee(emp);
        break;
    }
  }



}
