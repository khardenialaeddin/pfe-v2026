import { Component, HostListener } from '@angular/core';
import { Input, Output, EventEmitter } from '@angular/core';
import { Employe } from '../../../Models/Employe';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

@Component({
  selector: 'app-card-emp',
  imports: [CommonModule, FormsModule],
  templateUrl: './card-emp.html',
  styleUrl: './card-emp.css',
})
export class CardEmp {


  isMenuOpen = false;

  @HostListener('document:click')
  closeMenu() {
    this.isMenuOpen = false;
  }
  @Input() employee!: any;

  // Événement unique pour gérer toutes les actions du menu déroulant
  @Output() actionTriggered = new EventEmitter<string>();

  
  /**
   * Génère les initiales à partir du nom complet (ex: "Yessin Ktari" -> "YK")
   */
  get initials(): string {
    const name = this.employee?.nomComplet;
    if (!name) return '??';
    
    return name.split(' ') 
               .map((n: string) => n[0])
               .join('')
               .toUpperCase();
  }


  triggerAction(action: string) {
  console.log("Action émise :", action); // DEBUG : Vérifiez si ceci s'affiche dans la console
  this.actionTriggered.emit(action);
  this.isMenuOpen = false;
}

  toggleMenu(event: Event) {
    event.stopPropagation(); 
    this.isMenuOpen = !this.isMenuOpen;
  }



 nbProject(): number {
  if (this.employee?.affectations) {
    return this.employee.affectations.length;
  }

  return 0;
}


}

