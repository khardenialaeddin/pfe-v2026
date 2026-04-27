import { CommonModule, formatDate, isPlatformBrowser } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Chatbot } from '../../chatbot/chatbot';
import { Router } from '@angular/router';
import { EmployeService } from '../../Services/employe';
import { CongesService } from '../../Services/conges';
import { switchMap } from 'rxjs/internal/operators/switchMap';
import { map, of } from 'rxjs';
import { SocketService } from '../../Services2/socket-service';
import { Journee } from '../../Services2/journee';
import { Pause } from '../../Services2/pause';
import { MessageService } from '../../Services2/message';
import { NotifDrawer } from '../../notif-drawer/notif-drawer';

@Component({
  selector: 'app-conges',
  imports: [CommonModule, FormsModule, HttpClientModule, Chatbot, NotifDrawer],
  templateUrl: './conges.html',
  styleUrl: './conges.css',
})
export class CongesEmp implements OnInit {

  user     : any = {};
  employe  : any = {};
  message  : string = '';

  todayStr: string = '';
  minDateFin: string = '';
  dateDebutError: string = '';
  dateFinError: string = '';

  searchQuery  : string = '';
  activeFilter : string = 'Tous';
  filteredConges: any[] = [];

  selectedFile: File | null = null;

  conges: any[] = [];

  displayModal: boolean = false;
  type    : string = '';
  datedebut: string = '';
  motif   : string = '';
  datefin : string = '';

  
  drawerOpen  : boolean = false;
  unreadCount : number  = 0;       

  currentJournee  : any     = null;
  pauseEnCours    : boolean = false;
  showLogoutToast : boolean = false;
  logoutMessage   : string  = '';
  logoutBlocked   : boolean = false;


  constructor(
    private PauseService   : Pause,
    private socketService  : SocketService,
    private JourneeService : Journee,
    private employeService : EmployeService,
    private congesService  : CongesService,
    private messageService : MessageService,
    private router         : Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const raw = localStorage.getItem('user');
      this.user = raw ? JSON.parse(raw) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  // ─── Navigation ───────────────────────────────────────────────────────────
  ToDashbord()  { this.router.navigate(['/employe/dashboard']); }
  toPointages() { this.router.navigate(['/employe/pointage']);  }
  toRapports()  { this.router.navigate(['/employe/rapport']);   }

  getUserInitials(): string {
    return (this.employe?.nomComplet ?? '')
      .split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  }

  // ─── Déconnexion ──────────────────────────────────────────────────────────
  logout() {
    if (!isPlatformBrowser(this.platformId)) return;

    if (!this.currentJournee) { this.executerLogout(); return; }

    this.PauseService.getPausesByJournee(this.currentJournee.id).subscribe({
      next: (res: any) => {
        const now = new Date();
        const pauseActive = (res.data ?? []).find((p: any) =>
          p.statut === 'Approuvé' && new Date(p.dateFin) > now
        );
        if (pauseActive) { this.triggerToast('Terminez votre pause avant de vous déconnecter.'); return; }

        const attrs = this.currentJournee.attributes ?? this.currentJournee;
        if (!attrs.dateFin) { this.triggerToast('Pointez votre sortie avant de vous déconnecter.'); return; }

        this.executerLogout();
      },
      error: () => this.triggerToast('Erreur de vérification. Veuillez réessayer.')
    });
  }

  triggerToast(msg: string) {
    this.logoutMessage   = msg;
    this.showLogoutToast = true;
    setTimeout(() => { this.showLogoutToast = false; }, 3500);
  }

  executerLogout() {
    localStorage.removeItem('user');
    localStorage.removeItem('jwt');
    localStorage.removeItem('employe_theme');
    this.router.navigate(['/login']);
  }

  // ─── ngOnInit ─────────────────────────────────────────────────────────────

  ngOnInit() {
    if (!isPlatformBrowser(this.platformId)) return;
    const raw = localStorage.getItem('user');
    this.user = raw ? JSON.parse(raw) : null;
    if (!this.user) { this.router.navigate(['/login']); return; }
     const now = new Date();
  this.todayStr = this.formatDateStr(now);
    this.loadUserInfos();
  }

  loadUserInfos() {
    this.employeService.getEmployeByEmail(this.user.email).subscribe({
      next: (employe) => {
        this.employe = employe;
        if (this.employe?.id) {
          this.fetchConges(this.employe.id);
          this.checkTodayStatus(this.employe.id);
        }
      },
      error: (err) => console.error('❌ Employé:', err)
    });
  }

  fetchConges(id: number) {
    this.congesService.getCongesByEmploye(id).subscribe({
      next: (res: any) => {
        this.conges = res.data;
        this.filteredConges = [...this.conges];
        this.applyFilters();
      },
      error: (err) => console.error('❌ Congés:', err)
    });
  }

   formatDateStr(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

  checkTodayStatus(employeId: number) {
    const now   = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    this.JourneeService.getTodayPointage(employeId, today).subscribe({
      next: (res) => { this.currentJournee = res; },
      error: (err) => console.error('❌ Pointage:', err)
    });
  }

  // ─── Modal congé ──────────────────────────────────────────────────────────
  
  showDialog()   { this.displayModal = true; }
  closeDialog()  { this.displayModal = false; this.resetForm(); }
  
  resetForm() {
  this.type = '';
  this.datedebut = '';
  this.motif = '';
  this.datefin = '';
  this.selectedFile = null;
  this.message = '';
  this.minDateFin = this.todayStr;
  this.dateDebutError = '';
  this.dateFinError = '';
}
  closeDialogOnOverlay(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) this.closeDialog();
  }

  // ─── Validation chevauchement ─────────────────────────────────────────────

hasOverlapWithExisting(debut: string, fin: string): boolean {
  const newDebut = new Date(debut + 'T00:00:00');
  const newFin   = new Date(fin   + 'T00:00:00');

  return this.conges
    .filter(c => c.statut === 'Approuvé' || c.statut === 'En attente')
    .some(c => {
      const existDebut = new Date(c.dateDebut + 'T00:00:00');
      const existFin   = new Date(c.dateFin   + 'T00:00:00');
      // Chevauchement si : newDebut <= existFin AND newFin >= existDebut
      return newDebut <= existFin && newFin >= existDebut;
    });
}

getOverlappingConge(debut: string, fin: string): any | null {
  const newDebut = new Date(debut + 'T00:00:00');
  const newFin   = new Date(fin   + 'T00:00:00');

  return this.conges
    .filter(c => c.statut === 'Approuvé' || c.statut === 'En attente')
    .find(c => {
      const existDebut = new Date(c.dateDebut + 'T00:00:00');
      const existFin   = new Date(c.dateFin   + 'T00:00:00');
      return newDebut <= existFin && newFin >= existDebut;
    }) ?? null;
}

onDateDebutChange(value: string) {
  this.datedebut = value;
  this.dateDebutError = '';
  this.dateFinError = '';

  this.minDateFin = value || this.todayStr;

  if (this.datefin && this.datefin < value) {
    this.datefin = '';
  }

  // Vérifier chevauchement si les deux dates sont remplies
  if (this.datedebut && this.datefin) {
    this.validateDateRange();
  }
}

onDateFinChange(value: string) {
  this.datefin = value;
  this.dateFinError = '';

  if (this.datedebut && this.datefin) {
    this.validateDateRange();
  }
}


validateDateRange(): boolean {
  this.dateDebutError = '';
  this.dateFinError = '';

  const overlapping = this.getOverlappingConge(this.datedebut, this.datefin);
  if (overlapping) {
    const msg = `Période en conflit avec un congé ${overlapping.statut.toLowerCase()} `
      + `(${this.formatDisplay(overlapping.dateDebut)} → ${this.formatDisplay(overlapping.dateFin)})`;
    this.dateDebutError = msg;
    return false;
  }
  return true;
}

formatDisplay(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
}

calculerDuree(debut: string, fin: string): number {
  const d1 = new Date(debut);
  const d2 = new Date(fin);
  let jours = 0;
  const current = new Date(d1);
  while (current <= d2) {
    const jour = current.getDay();
    if (jour !== 0 && jour !== 6) jours++;
    current.setDate(current.getDate() + 1);
  }
  return jours;
}

  onFileSelected(event: any) { this.selectedFile = event.target.files[0]; }

  saveConge() {

     if (!this.employe?.type_conge) 
      { this.message = ' Profil de congé introuvable.'; return; }
  if (!this.type) 
    { this.message = ' Sélectionnez un type.'; return; }
  if (!this.datedebut || !this.datefin) 
    { this.message = 'Sélectionnez les dates.'; return; }


  if (!this.validateDateRange()) {
    this.message = ' Cette période chevauche un congé existant.';
    return;
  }
    const debut = new Date(this.datedebut + 'T00:00:00');
    const fin   = new Date(this.datefin   + 'T00:00:00');
    if (fin < debut) { this.message = ' La date de fin ne peut pas être antérieure au début.'; return; }

    const duree = Math.round((fin.getTime() - debut.getTime()) / 86400000) + 1;
    let finalType = this.type;
    if (this.type === 'maladie' && !this.selectedFile) finalType = 'paye';

    const nPaye = Number(this.employe.type_conge.paye);
    if (finalType === 'paye' && duree > nPaye) {
      this.message = ` Solde payé insuffisant (${duree}j demandés, ${nPaye}j dispos).`; return;
    }

    this.message = ' Envoi de votre demande...';

    const dataPayload = {
      type      : finalType,
      dateDebut : this.datedebut,
      dateFin   : this.datefin,
      raison    : this.motif || 'Demande de congé',
      statut    : 'En attente',
      dateDemande: formatDate(new Date(), 'yyyy-MM-dd', 'en-US'),
      employe   : this.employe.id
    };

    this.congesService.createConge(dataPayload).pipe(
      switchMap((res) => {
        const congeId = res?.data?.id;
        const notifData = {
          id         : congeId,
          documentId : res?.data?.documentId,
          employeNom : this.employe.nomComplet || 'Un employé',
          employeId  : this.employe.id,
          matricule  : this.employe.matricule  || '',
          type       : finalType, duree,
          dateDebut  : this.datedebut,
          dateFin    : this.datefin,
          raison     : this.motif || 'Demande de congé',
        };
        if (finalType === 'maladie' && this.selectedFile && congeId) {
          return this.congesService.uploadJustificatif(congeId, this.selectedFile).pipe(map(() => notifData));
        }
        return of(notifData);
      })
    ).subscribe({
      next: (notifData) => {
        this.socketService.emitNotification('nouvelle_demande_conge', notifData);
        this.message = (finalType === 'paye' && this.type === 'maladie')
          ? ' Enregistré en Congé Payé (justificatif manquant).'
          : ' Demande envoyée avec succès !';
        this.loadUserInfos();
        this.selectedFile = null;
        setTimeout(() => this.closeDialog(), 1000);
      },
      error: (err) => {
        this.message = ' Erreur : ' + (err.error?.error?.message || "L'envoi a échoué.");
      }
    });
  }

  // ─── Statistiques ─────────────────────────────────────────────────────────
  
  getEnAttenteCount()   : number { return this.conges?.filter(c => c.statut === 'En attente').length ?? 0; }
  getApprouvesCount()   : number { return this.conges?.filter(c => c.statut === 'Approuvé').length   ?? 0; }
  getJoursApprouvesCount(): number {
    return (this.conges ?? []).filter(c => c.statut === 'Approuvé').reduce((acc, c) => {
      return acc + Math.round((new Date(c.dateFin).getTime() - new Date(c.dateDebut).getTime()) / 86400000) + 1;
    }, 0);
  }

  // ─── Utilitaires affichage ────────────────────────────────────────────────
  getTypeEmoji(type: string): string { return '👤'; }
  calculateDuration(d: string, f: string): number {
    return Math.round((new Date(f).getTime() - new Date(d).getTime()) / 86400000) + 1;
  }
  getStatusClass(s: string) { if (s === 'Approuvé') return 'badge-success'; if (s === 'Réfusé') return 'badge-danger'; return 'badge-primary'; }
  getStatusIcon(s: string)  { if (s === 'Approuvé') return 'bi bi-check-circle'; if (s === 'Réfusé') return 'bi bi-x-circle'; return 'bi bi-clock-history'; }
  getStatusBorderClass(s: string) { if (s === 'Approuvé') return 'border-success'; if (s === 'Réfusé') return 'border-danger'; return 'border-pending'; }
  
  
  getMessageClass() {
    if (this.message.includes('✅') || this.message.includes('succès')) return 'msg-success';
    if (this.message.includes('⚠️') || this.message.includes('🚫') || this.message.includes('Erreur')) return 'msg-error';
    return 'msg-info';
  }
  getMessageIcon() {
    if (this.message.includes('✅')) return 'bi bi-check-circle-fill';
    if (this.message.includes('🚫') || this.message.includes('Erreur')) return 'bi bi-x-octagon-fill';
    if (this.message.includes('⚠️')) return 'bi bi-exclamation-triangle-fill';
    return 'bi bi-info-circle-fill';
  }

  // ─── Filtres ──────────────────────────────────────────────────────────────
  applyFilters() {
    let result = [...this.conges];
    if (this.activeFilter !== 'Tous') {
      const map: Record<string, string> = { 'En attente': 'En attente', 'Approuvés': 'Approuvé', 'Refusés': 'Réfusé' };
      result = result.filter(c => c.statut === map[this.activeFilter]);
    }
    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      result = result.filter(c =>
        c.type?.toLowerCase().includes(q) ||
        c.raison?.toLowerCase().includes(q) ||
        c.statut?.toLowerCase().includes(q)
      );
    }
    this.filteredConges = result;
  }

  getCountForFilter(f: string): number {
  if (f === 'Tous')       return this.conges.length;
  if (f === 'En attente') return this.getEnAttenteCount();
  if (f === 'Approuvés')  return this.getApprouvesCount();
  if (f === 'Refusés')    return this.conges.filter(c => c.statut === 'Réfusé').length;
  return 0;
}

  setFilter(filter: string) { this.activeFilter = filter; this.applyFilters(); }
  onSearch(event: Event)    { this.searchQuery = (event.target as HTMLInputElement).value; this.applyFilters(); }



}
