import { Component } from '@angular/core';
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

  showActionsModal = false;
  showCalendarModal = false;

    // Calendrier
  weekDays = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  currentDate = new Date();
  currentYear: number = this.currentDate.getFullYear();
  currentMonth: number = this.currentDate.getMonth();
  calendarWeeks: any[][] = [];
  selectedDate: Date | null = null;

@Input() employee!: any; 

  @Output() edit = new EventEmitter<void>();
  @Output() viewCalendar = new EventEmitter<void>();
  @Output() suspend = new EventEmitter<void>();
  @Output() delete = new EventEmitter<any>();


  get initials(): string {
    console.log('Employee data in CardEmp:', this.employee);
   const name = this.employee?.nomComplet;
  if (!name) return '??';
  
  return name.split(' ') 
             .map((n: any) => n[0])
             .join('')
             .toUpperCase();
  }

  openActionsModal() {
    this.showActionsModal = true;
  }

  closeActionsModal() {
    this.showActionsModal = false;
  }


  closeCalendarModal() {
    this.showCalendarModal = false;
  }

  closeCalendarOnOverlay(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closeCalendarModal();
    }
  }


  // Mettez à jour vos méthodes pour émettre les événements
  onEdit() {
    this.edit.emit();
    this.closeActionsModal();
  }

  onViewCalendar() {
    this.viewCalendar.emit();
    this.closeActionsModal();
  }

  onSuspend() {
    this.suspend.emit();
    this.closeActionsModal();
  }

  onDeleteEmployee(emp: any) {
    this.delete.emit(emp);
    this.closeActionsModal();
  }

  closeOnOverlay(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closeActionsModal();
    }
  }




  

}
