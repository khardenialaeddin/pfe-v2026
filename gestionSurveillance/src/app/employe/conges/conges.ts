import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

@Component({
  selector: 'app-conges',
  imports: [CommonModule, FormsModule,HttpClientModule,],
  templateUrl: './conges.html',
  styleUrl: './conges.css',
})
export class CongesEmp {

  
   user: any = {};

   
  selectedFile: File | null = null;

    displayModal: boolean = false;
    type: string = '';
    datedebut: string = '';
    motif: string = '';
    datefin: string = '';

  constructor(private router: Router,@Inject(PLATFORM_ID) private platformId: Object
          
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }
    }
  }

  ToDashbord(){this.router.navigate(['/employe/dashboard']);}

  toPointages(){this.router.navigate(['/employe/pointage']);}

  toRapports(){this.router.navigate(['/employe/rapport']);}


   //log out 
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }


  showDialog() {
    this.displayModal = true;
  }

  closeDialog() {
    this.displayModal = false;
    this.resetForm();
  }

  resetForm() {
    this.type = '';
    this.datedebut = '';
    this.motif = '';
  }

  closeDialogOnOverlay(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closeDialog();
    }
  }

  saveConge() {
    // Logique de sauvegarde ici
    console.log('Demande de congé soumise', {
      type: this.type,
      datedebut: this.datedebut,
      motif: this.motif
    });
    // Après sauvegarde, fermer le modal
    this.closeDialog();
  }



  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }
    }
  
  }

onFileSelected(event: any) {
  const file = event.target.files[0];
  if (file) {
    this.selectedFile = file;
    console.log('Fichier sélectionné:', file.name);
  }
}


}
