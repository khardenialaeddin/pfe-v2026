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

  currentDate    = new Date();
  selectedDate   : Date | null = null;
  selectedJournee: any = null;
  journeesDuMois : any[] = [];

  joursSemaine = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  moisNoms     = ['Janvier','Février','Mars','Avril','Mai','Juin',
                  'Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

  constructor(private journeeService: Journee) {}

  ngOnInit() { this.loadJourneesDuMois(); }

  get moisAffiche(): string {
    return `${this.moisNoms[this.currentDate.getMonth()]} ${this.currentDate.getFullYear()}`;
  }

  moisPrecedent() {
    this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() - 1, 1);
    this.selectedDate = null; this.selectedJournee = null;
    this.loadJourneesDuMois();
  }

  moisSuivant() {
    this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() + 1, 1);
    this.selectedDate = null; this.selectedJournee = null;
    this.loadJourneesDuMois();
  }

  loadJourneesDuMois() {
    if (!this.employe?.id) return;
    const annee = this.currentDate.getFullYear();
    const mois  = this.currentDate.getMonth();
    const debut = new Date(annee, mois, 1).toISOString();
    const fin   = new Date(annee, mois + 1, 0, 23, 59, 59).toISOString();
    this.journeeService.getJourneesByEmployeAndPeriode(this.employe.id, debut, fin).subscribe({
      next : (res: any) => { this.journeesDuMois = res.data; },
      error: (err: any)  => console.error('❌ Journées:', err)
    });
  }

  getJoursDuMois(): (Date | null)[] {
    const annee = this.currentDate.getFullYear();
    const mois  = this.currentDate.getMonth();
    let premier = new Date(annee, mois, 1).getDay();
    premier = premier === 0 ? 6 : premier - 1;
    const nbJours = new Date(annee, mois + 1, 0).getDate();
    const jours: (Date | null)[] = [];
    for (let i = 0; i < premier; i++) jours.push(null);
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
    return date.getDay() === 0 || date.getDay() === 6;
  }

  isConge(date: Date | null): boolean {
    if (!date || !this.employe?.conges) return false;
    const dateNorm = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    return this.employe.conges.some((c: any) => {
      if (c.statut?.trim() !== 'Approuvé') return false;
      const debut = new Date(c.dateDebut);
      const fin   = new Date(c.dateFin);
      return dateNorm >= new Date(debut.getFullYear(), debut.getMonth(), debut.getDate()) &&
             dateNorm <= new Date(fin.getFullYear(),   fin.getMonth(),   fin.getDate());
    });
  }

  isFuture(date: Date | null): boolean {
    if (!date) return false;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return date > today;
  }

  isJourInaccessible(date: Date | null): boolean {
    return this.isWeekend(date) || this.isConge(date) || this.isFuture(date);
  }

  getStatutJour(date: Date | null): string {
    if (!date) return '';
    // ✅ Congé prioritaire sur tout (même weekend)
    if (this.isConge(date))   return 'conge';
    if (this.isWeekend(date)) return 'weekend';
    if (this.isFuture(date))  return 'future';
    const j = this.getJourneeParDate(date);
    if (!j) return 'absent';
    if (j.Retard) return 'retard';
    return 'present';
  }

  isToday(date: Date | null): boolean {
    if (!date) return false;
    const t = new Date();
    return date.getDate() === t.getDate() &&
           date.getMonth() === t.getMonth() &&
           date.getFullYear() === t.getFullYear();
  }

  isSelected(date: Date | null): boolean {
    if (!date || !this.selectedDate) return false;
    return date.getDate()    === this.selectedDate.getDate() &&
           date.getMonth()   === this.selectedDate.getMonth() &&
           date.getFullYear()=== this.selectedDate.getFullYear();
  }

  selectDate(date: Date | null) {
    if (!date || this.isJourInaccessible(date)) return;
    this.selectedDate    = date;
    this.selectedJournee = this.getJourneeParDate(date);
  }

  // ─── Calculs heures ───────────────────────────────────────────────────────
  getHeuresTotalesBrutes(): string {
    if (!this.selectedJournee?.dateDebut || !this.selectedJournee?.dateFin) return '--';
    const diff = Math.floor(
      (new Date(this.selectedJournee.dateFin).getTime() -
       new Date(this.selectedJournee.dateDebut).getTime()) / 60000
    );
    return this._fmt(diff);
  }

  getMinutesPauses(): number {
    return this.getApprovedPauses().reduce((acc, p) => {
      if (!p.DateDebut || !p.dateFin) return acc;
      return acc + Math.floor(
        (new Date(p.dateFin).getTime() - new Date(p.DateDebut).getTime()) / 60000
      );
    }, 0);
  }

  getHeuresNettes(): string {
    if (!this.selectedJournee?.dateDebut || !this.selectedJournee?.dateFin) return '--';
    const brutes = Math.floor(
      (new Date(this.selectedJournee.dateFin).getTime() -
       new Date(this.selectedJournee.dateDebut).getTime()) / 60000
    );
    return this._fmt(Math.max(brutes - this.getMinutesPauses(), 0));
  }

  private _fmt(min: number): string {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m > 0 ? `${h}h ${m}min` : `${h}h`;
  }

  getApprovedPauses(): any[] {
    if (!this.selectedJournee?.pauses) return [];
    return this.selectedJournee.pauses.filter(
      (p: any) => p.statut === 'Approuvé' || p.statut === 'Terminé'
    );
  }

  estPauseEnRetard(pause: any): boolean {
    return pause.retard === true;
  }

  calculerDureePause(debut: string, fin: string): string {
    if (!debut || !fin) return '--';
    const diff = Math.floor(
      (new Date(fin).getTime() - new Date(debut).getTime()) / 60000
    );
    return diff >= 60 ? `${Math.floor(diff/60)}h ${diff%60}min` : `${diff} min`;
  }

  formatHeure(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
  }

  formatDateSelectionnee(): string {
    if (!this.selectedDate) return '';
    return `${this.selectedDate.getDate()} ${this.moisNoms[this.selectedDate.getMonth()]} ${this.selectedDate.getFullYear()}`;
  }

  get statutLabel(): string {
    if (!this.selectedJournee) return 'Absent';
    if (this.selectedJournee.Retard === true) return 'Retard';
    return 'Présent';
  }

  // ✅ Stats du mois (jours ouvrables non congés)
  getStatsMois() {
    const jours = this.getJoursDuMois().filter(
      d => d && !this.isWeekend(d) && !this.isConge(d) && !this.isFuture(d)
    );
    const ouvrables = jours.length;
    const presences = jours.filter(d => this.getJourneeParDate(d)).length;
    const retards   = jours.filter(d => this.getJourneeParDate(d)?.Retard).length;
    const absences  = ouvrables - presences;
    return { ouvrables, presences, retards, absences };
  }
}