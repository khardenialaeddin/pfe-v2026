import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, NgZone, PLATFORM_ID, ViewChild } from '@angular/core';
import { Projects } from '../../Services/projects';
import { Projet } from '../../Models/Projet';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { EmployeService } from '../../Services/employe';
import { Router, ActivatedRoute } from '@angular/router';
import { forkJoin, of, switchMap } from 'rxjs';
import { Affectation } from '../../Services/affectation';
import { SocketService } from '../../Services2/socket-service';
import { CustomNotification } from '../../custom-notification/custom-notification';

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


  today: string = new Date().toISOString().split('T')[0];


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
  projectToDelete: Projet | null = null;


  constructor(private socketService: SocketService,
      private ngZone: NgZone,
      private cdr: ChangeDetectorRef,
    private ProjectsService: Projects,
    private EmployeService: EmployeService,
    private AffectationService: Affectation,
    private router: Router, private route: ActivatedRoute, @Inject(PLATFORM_ID) private platformId: Object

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

  ToConges() { this.router.navigate(['/admin/conges']); }

  toPauses() { this.router.navigate(['/admin/pauses']); }

  toDashbord() { this.router.navigate(['/admin/dashboard']); }

  toNotifications() { this.router.navigate(['/admin/notifications']); }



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
    if (form.valid && this.selectedCount > 0) {
      const newProject = new Projet('', this.titre, this.description, this.dateLimite);

      this.ProjectsService.addProject(newProject).subscribe({
        next: (res) => {
          const projetId = res?.data?.id; // Ou documentId selon ta version

          if (!projetId) return;

          const affectations$ = this.selectedEmployes.map((empId: any) =>
            this.AffectationService.affecter(projetId.toString(), empId.toString())
          );

          // UN SEUL subscribe ici
          forkJoin(affectations$).subscribe({
            next: (results) => {
              console.log('Affectations réussies :', results);
              this.ngOnInit();
              this.onClose();
            },
            error: (err) => {
              console.error("Erreur d'affectation :", err);
              this.ngOnInit();
              this.onClose();
            }
          });
        },
        error: (err) => console.error("Erreur projet :", err)
      });
    }
  }



  //////////////////log out/////////////////////////////////////////////////////////////// 
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }
///////delete projet ///////////////////////////////////////////////////////////////////// 
  onDelete(p: Projet) {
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
  if (!this.projectToDelete) return;

  const project = this.projects.find(
    (prj) => prj.idProjet === this.projectToDelete?.idProjet
  );

  if (!project) return;
  this.docId = project.documentId;

  this.docId = project.documentId;
  if (!this.docId) {
    console.error('documentId manquant sur le projet');
    return;
  }

  const anciennes = this.affectations.filter((a: any) => a.projet?.id === project.id);

  console.log('Affectations à supprimer:', anciennes);

  const deleteRequests$ = anciennes.map((a: any) =>
    this.AffectationService.deleteAffectationByProject(a.documentId || a.id));

  // 3. Supprimer affectations D'ABORD, puis le projet
  const executeSuppression = deleteRequests$.length > 0
    ? forkJoin(deleteRequests$)
    : of([]);

  executeSuppression.subscribe({
    next: () => {
      console.log('Affectations supprimées, suppression du projet...');

      // 4. Supprimer le projet après
      this.ProjectsService.deleteProjet(this.docId).subscribe({
        next: () => {
          console.log('Projet supprimé avec succès');
          this.ngOnInit();
          this.cancelDelete();
        },
        error: (err) => {
          console.error('Erreur suppression projet:', err);
          this.cancelDelete();
        }
      });
    },
    error: (err) => {
      console.error('Erreur suppression affectations:', err);
      this.cancelDelete();
    }
  });
}

/////////// view rapport /////////////////////////////////////////////////////////////////
  onViewReports(id: Projet) {
    console.log('View reports for project with ID:', id);
  }

  ////////edit projet ///////////////////////////////////////////////////////////////////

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
    this.selectedProject.datelimite = new Date(this.selectedProject.datelimite).toISOString().split('T')[0];
  }

  const affectationsActuelles = this.affectations.filter(
    (a: any) => (a.projet?.id === project.id || a.projetId === project.id)
  );

  this.editSelectedEmployes = affectationsActuelles.map((a: any) => a.employe?.id || a.employeId);
  this.editSelectedCount = this.editSelectedEmployes.length;

  this.displayEditModal = true;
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
              this.ngOnInit();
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

  //////////////////ng On Init ///////////////////////////////////////////////////////////
    @ViewChild('notif') notification!: CustomNotification
  ngOnInit() {
     this.ProjectsService.GetAll().subscribe((res) => {
      this.projects = res.data;

      this.totalAffectations = this.projects.reduce((total, project) => {
        return total + (project.affectations?.length || 0);
      }, 0);

      console.log('Nouveau total des affectations:', this.totalAffectations);
    });

    this.EmployeService.GetAll().subscribe({
      next: (res) => {
        this.employes = res.data;
        console.log('Employes loaded:', this.employes);
      },
      error: (err) => {
        console.error('Error loading employes:', err);
        this.employes = [];
      }
    });

    this.AffectationService.getAll().subscribe({
      next: (res) => {
        this.affectations = res.data;
        console.log('Affectations loaded:', this.affectations);
      },
      error: (err) => {
        console.error('Error loading affectations:', err);
        this.affectations = [];
      }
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
          if (this.notification) {
            this.notification.show('Nouvelle demande Congé !', `L'employé ${data.employeNom} a envoyé une demande.`);
          }

          // Force la détection de changements
          this.cdr.detectChanges();
        });
      });

  }

}
