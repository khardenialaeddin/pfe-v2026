import {
  ChangeDetectorRef, Component, EventEmitter,
  Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { MessageService } from '../Services2/message';
import { SocketService } from '../Services2/socket-service';

@Component({
  selector: 'app-notif-drawer',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './notif-drawer.html',
  styleUrl: './notif-drawer.css'
})
export class NotifDrawer implements OnInit, OnDestroy, OnChanges {

  @Input()  userId       : any;
  @Input()  open         : boolean       = false;
  @Output() closeDrawer  = new EventEmitter<void>();
  @Output() unreadChange = new EventEmitter<number>();

  messages           : any[]       = [];
  loading            : boolean     = false;
  marquageEnCours    : Set<number> = new Set();
  // ✅ Indicateur de nouveau message reçu en temps réel
  nouveauMessage     : boolean     = false;

  private subs       : Subscription[] = [];

  constructor(
    private messageService: MessageService,
    private socketService : SocketService,
    private cdr           : ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    if (this.userId) this.charger();
    
    const sub = this.socketService.listenToNotifications('nouvelle_message').subscribe((data: any) => {
      // Vérifier que le message est destiné à cet employé
      if (this.userId && Number(data?.destinataireId) !== Number(this.userId)) return;

      const nouveau = {
        id        : data.messageId ?? Date.now(),
        documentId: data.documentId ?? null,
        estLu     : false,
        sujet     : data.sujet   ?? '(sans sujet)',
        contenu   : data.contenu ?? '',
        priorite  : data.priorite ?? 'normale',
        dateEnvoi : data.dateEnvoi ?? new Date().toISOString(),
      };

      // ✅ Insérer en tête de liste (plus récent en premier)
      this.messages = [nouveau, ...this.messages];
      this._emitUnread();

      // ✅ Indicateur visuel si le drawer est fermé
      if (!this.open) this.nouveauMessage = true;

      this.cdr.detectChanges();
    });
    this.subs.push(sub);
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }

  // ✅ Recharger quand le drawer s'ouvre (pour être sûr d'avoir les derniers messages)
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['open']?.currentValue === true && this.userId) {
      this.nouveauMessage = false;
      this.charger();
    }
  }

  // ─── Charger les messages depuis Strapi ───────────────────────────────────
  charger(): void {
    if (!this.userId) return;
    this.loading = true;

    const sub = this.messageService.getMessagesByDestinataire(this.userId).subscribe({
      next: (res: any) => {
        this.messages = this._transformer(res.data ?? []);
        this._emitUnread();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; }
    });
    this.subs.push(sub);
  }

  // ─── effacer message ─────────────────────────────────────────

  viderListe(): void {
  const aSupprimer = [...this.messages];

  aSupprimer.forEach(msg => {
    const key = msg.documentId ?? msg.id;
    this.messageService.deleteDestinataireMessage(key).subscribe({
      next: () => {
        this.messages = this.messages.filter(m => m.id !== msg.id);
        this._emitUnread();
        this.cdr.detectChanges();
      },
      error: (err) => console.error('❌ Suppression message:', err)
    });
  });

  this.nouveauMessage = false;
}


  // ─── Marquer un message comme lu ─────────────────────────────────────────
  marquerLu(msg: any): void {
    if (msg.estLu || this.marquageEnCours.has(msg.id)) return;
    this.marquageEnCours.add(msg.id);

    const key = msg.documentId ?? msg.id;
    const sub = this.messageService.setLu(key).subscribe({
      next: () => {
        msg.estLu = true;
        this.marquageEnCours.delete(msg.id);
        this._emitUnread();
        this.cdr.detectChanges();
      },
      error: () => this.marquageEnCours.delete(msg.id)
    });
    this.subs.push(sub);
  }

  // ─── Marquer tous comme lus ───────────────────────────────────────────────
  marquerTousLus(): void {
    this.messages.filter(m => !m.estLu).forEach(m => this.marquerLu(m));
  }

  // ─── Fermer ───────────────────────────────────────────────────────────────
  fermer(): void {
    this.nouveauMessage = false;
    this.closeDrawer.emit();
  }

  // ─── Utilitaires ─────────────────────────────────────────────────────────
  getNonLus(): number {
    return this.messages.filter(m => !m.estLu).length;
  }

  private _emitUnread(): void {
    this.unreadChange.emit(this.getNonLus());
  }

  private _transformer(data: any[]): any[] {
    return data
      .map((d: any) => ({
        id        : d.id,
        documentId: d.documentId,
        estLu     : d.estLu,
        sujet     : d.message?.sujet    ?? '(sans sujet)',
        contenu   : d.message?.contenu  ?? '',
        priorite  : d.message?.priorite ?? 'normale',
        dateEnvoi : d.message?.dateEnvoi ?? d.createdAt,
      }))
      .sort((a, b) => new Date(b.dateEnvoi).getTime() - new Date(a.dateEnvoi).getTime());
  }

  formatDate(d: string): string {
    if (!d) return '--';
    const date = new Date(d), now = new Date();
    const diff = Math.floor((now.getTime() - date.getTime()) / 60000);
    if (diff < 1)    return 'À l\'instant';
    if (diff < 60)   return `Il y a ${diff} min`;
    if (diff < 1440) return `Il y a ${Math.floor(diff / 60)}h`;
    return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
  }

  getPrioriteClass(p: string): string {
    if (p === 'haute') return 'prio-haute';
    if (p === 'basse') return 'prio-basse';
    return 'prio-normale';
  }

  getPrioriteLabel(p: string): string {
    if (p === 'haute') return 'Urgent';
    if (p === 'basse') return 'Faible';
    return 'Normal';
  }
}