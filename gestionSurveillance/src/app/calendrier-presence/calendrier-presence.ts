import { Component, Input, OnInit } from '@angular/core';
import { Journee } from '../Services2/journee';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-calendrier-presence',
  imports: [CommonModule],
  templateUrl: './calendrier-presence.html',
  styleUrl: './calendrier-presence.css',
})
export class CalendrierPresence implements OnInit {
   @Input() employe: any;

  currentDate = new Date();
  selectedDate: Date | null = null;
  selectedJournee: any = null;
  journeesDuMois: any[] = [];
  congesDuMois: any[] = [];
  conges:any;

  joursSemaine = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  moisNoms = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
              'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

  constructor(private journeeService: Journee) {}

  ngOnInit() {
    this.loadJourneesDuMois();
  }

  get moisAffiche(): string {
    return `${this.moisNoms[this.currentDate.getMonth()]} ${this.currentDate.getFullYear()}`;
  }

  moisPrecedent() {
    this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() - 1, 1);
    this.selectedDate = null;
    this.selectedJournee = null;
    this.loadJourneesDuMois();
  }

  moisSuivant() {
    this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() + 1, 1);
    this.selectedDate = null;
    this.selectedJournee = null;
    this.loadJourneesDuMois();
  }

  loadJourneesDuMois() {
    if (!this.employe?.id) return;

    const annee = this.currentDate.getFullYear();
    const mois = this.currentDate.getMonth();
    const debut = new Date(annee, mois, 1).toISOString();
    const fin = new Date(annee, mois + 1, 0, 23, 59, 59).toISOString();

    this.journeeService.getJourneesByEmployeAndPeriode(this.employe.id, debut, fin).subscribe({
      next: (res: any) => {
        this.journeesDuMois = res.data;
        console.log('✅ Journées du mois :', this.journeesDuMois);
      },
      error: (err) => console.error('❌ Erreur chargement journées:', err)
    });

    this.conges = this.employe.conges;
    console.log(this.conges)
  }

  // Lundi = index 0, Dimanche = index 6
  getJoursDuMois(): (Date | null)[] {
    const annee = this.currentDate.getFullYear();
    const mois = this.currentDate.getMonth();
    
    // Convertir dimanche(0) en 6, lundi(1) en 0, etc.
    let premierJour = new Date(annee, mois, 1).getDay();
    premierJour = premierJour === 0 ? 6 : premierJour - 1;
    
    const nbJours = new Date(annee, mois + 1, 0).getDate();

    const jours: (Date | null)[] = [];
    for (let i = 0; i < premierJour; i++) jours.push(null);
    for (let i = 1; i <= nbJours; i++) jours.push(new Date(annee, mois, i));
    return jours;
  }

  getJourneeParDate(date: Date | null): any {
    if (!date) return null;
    return this.journeesDuMois.find(j => {
      const d = new Date(j.dateDebut);
      return d.getUTCDate() === date.getDate() &&
             d.getUTCMonth() === date.getMonth() &&
             d.getUTCFullYear() === date.getFullYear();
    });
  }

  isWeekend(date: Date | null): boolean {
    if (!date) return false;
    const jour = date.getDay();
    return jour === 0 || jour === 6; // 0=dimanche, 6=samedi
  }

isConge(date: Date | null): boolean {
  if (!date || !this.employe?.conges) return false;
  return this.employe.conges.some((c: any) => {
    if (c.statut !== 'Approuvé') return false;

    const debut = new Date(c.dateDebut);
    const fin = new Date(c.dateFin);
    
    const debutNorm = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate());
    const finNorm   = new Date(fin.getFullYear(),   fin.getMonth(),   fin.getDate());
    const dateNorm  = new Date(date.getFullYear(),  date.getMonth(),  date.getDate());

    return dateNorm >= debutNorm && dateNorm <= finNorm;
  });
}
  isJourInaccessible(date: Date | null): boolean {
    return this.isWeekend(date) || this.isConge(date);
  }

  getStatutJour(date: Date | null): string {
    if (!date) return '';
    if (this.isWeekend(date)) return 'weekend';
    if (this.isConge(date)) return 'conge';
    const journee = this.getJourneeParDate(date);
    if (!journee) return '';
    if (journee.Retard) return 'retard';
    return 'present';
  }

  isToday(date: Date | null): boolean {
    if (!date) return false;
    const today = new Date();
    return date.getDate() === today.getDate() &&
           date.getMonth() === today.getMonth() &&
           date.getFullYear() === today.getFullYear();
  }

  isSelected(date: Date | null): boolean {
    if (!date || !this.selectedDate) return false;
    return date.getDate() === this.selectedDate.getDate() &&
           date.getMonth() === this.selectedDate.getMonth() &&
           date.getFullYear() === this.selectedDate.getFullYear();
  }

  selectDate(date: Date | null) {
    if (!date || this.isJourInaccessible(date)) return;
    this.selectedDate = date;
    this.selectedJournee = this.getJourneeParDate(date);
    console.log('Journée :', this.selectedJournee);
    console.log('Retard :', this.selectedJournee?.Retard);
    console.log('Statut :', this.statutLabel);
  }

  getHeuresTotales(): string {
    if (!this.selectedJournee?.dateDebut || !this.selectedJournee?.dateFin) return '--';
    const debut = new Date(this.selectedJournee.dateDebut);
    const fin = new Date(this.selectedJournee.dateFin);
    const diff = Math.floor((fin.getTime() - debut.getTime()) / 1000 / 60);
    const h = Math.floor(diff / 60);
    const m = diff % 60;
    return `${h}h ${m}min`;
  }

  formatHeure(dateStr: string): string {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

  formatDateSelectionnee(): string {
    if (!this.selectedDate) return '';
    return `${this.selectedDate.getDate()} ${this.moisNoms[this.selectedDate.getMonth()].substring(0, 4)} ${this.selectedDate.getFullYear()}`;
  }

  get statutLabel(): string {
    if (!this.selectedJournee) return 'Absent';
    if (this.selectedJournee.Retard === true) return 'Retard';
    return 'Présent';
  }
  
 getApprovedPauses(): any[] {
  if (!this.selectedJournee?.pauses) return [];
  return this.selectedJournee.pauses.filter((p: any) => p.statut === 'Approuvé' || p.statut === "Terminé");
}

calculerDureePause(debut: string, fin: string): string {
  if (!debut || !fin) return '--';
  const diff = Math.floor((new Date(fin).getTime() - new Date(debut).getTime()) / 1000 / 60);
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return h > 0 ? `${h}h ${m}min` : `${m}min`;
}

}
