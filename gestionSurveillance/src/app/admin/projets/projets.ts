import { isPlatformBrowser } from '@angular/common';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { Projects } from '../../Services/projects';
import { Projet } from '../../Models/Projet';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { EmployeService } from '../../Services/employe';
import { Affectation } from '../../Services/affectation';
import { Router, ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-projets',
  imports: [CommonModule, FormsModule],
  templateUrl: './projets.html',
  styleUrl: './projets.css',
})
export class Projets {

 user: any = {};
 projects: any[] = [];
 selectedCount: number = 0;

 showModal: boolean = false;
 formSubmitted = false;


  today: string = new Date().toISOString().split('T')[0];


  titre: string = '';
  description: string = '';
  dateLimite: Date = new Date();

  employes: any[] = [];
  selectedEmployes: any[] = [];

  affectations: any[] = [];
  affectationsByProject: any[] = [];
  totalAffectations: number = 0;


  idemploye: string = '';
  ARTtId: string = '';
  docId: string = '';

  showDeleteConfirm: boolean = false;
  projectToDelete: Projet | null = null;


  constructor(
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

  ToEmployee(){this.router.navigate(['/admin/employes']);}

  ToSurveillance(){}

  ToConges(){this.router.navigate(['/admin/conges']);}

  toPauses(){this.router.navigate(['/admin/pauses']);}

  toDashbord(){this.router.navigate(['/admin/dashboard']);}

  toNotifications(){ this.router.navigate(['/admin/notifications']);}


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
            this.loadProjects(); 
            this.onClose();
          },
          error: (err) => {
            console.error("Erreur d'affectation :", err);
            this.loadProjects();
            this.onClose();
          }
        });
      },
      error: (err) => console.error("Erreur projet :", err)
    });
  }
}



   //log out 
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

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

  if (!project) {
    console.error('Projet introuvable dans la liste');
    return;
  }
  this.docId = project.documentId;

  if (!this.docId) {
    console.error('documentId manquant sur le projet');
    return;
  }
  console.log('Suppression du projet:', this.projectToDelete.titre);
  console.log('documentId:', this.docId);

  this.ProjectsService.deleteProjet(this.docId).subscribe({
    next: () => {
      console.log('Projet supprimé avec succès');
      this.loadProjects();
      this.cancelDelete();
    },
    error: (err) => {
      console.error('Erreur lors de la suppression:', err);
      this.cancelDelete();
    }
  });
}


  onViewReports(id: Projet) {
    console.log('View reports for project with ID:', id);
  }

  onEdit(id: Projet) {
    console.log('Edit project with ID:', id);
  }

  onOpenModal() {
    this.showModal = true;
  }



 ngOnInit() {
    this.loadProjects();
    this.ProjectsService.GetAll().subscribe({
      next: (res) => {
        this.projects = res.data;
      },
      error: (err) => {
        console.error('Error loading projects:', err);
        this.projects = [];
      }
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


  }

  loadProjects(): void {
  this.ProjectsService.GetAll().subscribe((res) => {
    this.projects = res.data;
    
    this.totalAffectations = this.projects.reduce((total, project) => {
      return total + (project.affectations?.length || 0);
    }, 0);

    console.log('Nouveau total des affectations:', this.totalAffectations);
  });
}
}
