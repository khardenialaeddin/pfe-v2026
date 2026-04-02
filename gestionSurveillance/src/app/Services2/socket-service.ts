import { Injectable, OnDestroy } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable, Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SocketService implements OnDestroy {

  private socket: Socket;
  private readonly url: string = 'http://localhost:1337';

  // ─── Cache des observables pour éviter la multiplication des listeners ────
  private _listeners = new Map<string, Observable<any>>();
  private _destroy$ = new Subject<void>();

  constructor() {
    this.socket = io(this.url, {
      transports          : ['websocket', 'polling'],
      reconnection        : true,
      reconnectionDelay   : 3000,
      reconnectionAttempts: Infinity,
    });

    this.socket.on('connect',       () => console.log('🔌 Socket connecté'));
    this.socket.on('disconnect',    () => console.warn('⚠️ Socket déconnecté'));
    this.socket.on('connect_error', (err: any) => console.error('❌ Erreur socket:', err.message));

    // ✅ Nettoyer le cache des listeners lors d'une reconnexion
    // (les handlers .on() sont automatiquement réinscrits par socket.io-client)
    this.socket.on('reconnect', () => {
      console.log('🔄 Socket reconnecté — listeners actifs');
    });
  }

  // ─── Nettoyage lors de la destruction du service ─────────────────────────
  ngOnDestroy(): void {
    this._destroy$.next();
    this._destroy$.complete();
    this.socket.disconnect();
  }

  // ─── Émettre un événement générique vers le serveur ──────────────────────
  emitNotification(event: string, data: any): void {
    if (!this.socket.connected) {
      console.warn(`⚠️ emitNotification(${event}) ignoré — socket déconnecté`);
      return;
    }
    this.socket.emit(event, data);
  }



  // ─── Écouter un événement — UN SEUL listener par event (mis en cache) ────
  listenToNotifications(event: string): Observable<any> {
    if (this._listeners.has(event)) {
      return this._listeners.get(event)!;
    }
    const obs = new Observable((subscriber) => {
      const handler = (data: any) => subscriber.next(data);
      this.socket.on(event, handler);
      return () => {
        this.socket.off(event, handler);
        this._listeners.delete(event);
      };
    });
    this._listeners.set(event, obs);
    return obs;
  }

 // ________________ messagerie _________________________
 
  onNouveauMessage(): Observable<any> {
  return this.listenToNotifications('nouvelle_message');
}

  // ─── Signal pointage arrivée → démarrer la surveillance ──────────────────
  demarrerAgent(employeId: number, journeeId: number): void {
    this.socket.emit('demarrer_agent', {
      employeId,
      journeeId,
      heure: new Date().toLocaleTimeString()
    });
  }

  // ─── Signal pointage sortie → arrêter la surveillance ────────────────────
  arreterAgent(employeId: number): void {
    this.socket.emit('arreter_agent', {
      employeId,
      heure: new Date().toLocaleTimeString()
    });
  }

  // ─── Demander une capture manuelle (admin) ────────────────────────────────
  demanderCapture(employeId: number): void {
    this.socket.emit('demande_capture', { employeId });
  }

  // ─── Nettoyer les pauses en attente au pointage sortie ───────────────────
  nettoyerPausesSortie(employeId: number, journeeId: number): void {
    this.socket.emit('pointage_sortie_nettoyage_pauses', {
      employeId,
      journeeId,
      dateAction: new Date().toISOString()
    });
  }

  // ─── Demander à l'agent d'afficher sa fenêtre ────────────────────────────
  afficherConsoleAgent(): void {
    this.socket.emit('show_console', {});
  }

  // ─── Ping l'agent et attend le pong (timeout 3s) ─────────────────────────
  pingAgent(employeId: number): Observable<{
    employeId: number;
    installe: boolean;
    connecte: boolean;
    actifEmploye: boolean;
    journeeId: number | null;
    heure: string | null;
  }> {
    const defaultStatus = {
      employeId,
      installe    : false,
      connecte    : false,
      actifEmploye: false,
      journeeId   : null,
      heure       : null,
    };

    return new Observable((subscriber) => {
      let resolved = false;

      const resolve = (result: typeof defaultStatus) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timer);
        this.socket.off('pong_agent', handler);
        subscriber.next(result);
        subscriber.complete();
      };

      const handler = (data: any) => {
        // Ignorer les pongs destinés à un autre employé
        if (Number(data?.employeId) !== Number(employeId)) return;
        resolve({
          employeId,
          installe    : data?.installe    === true,
          connecte    : data?.connecte    === true,
          actifEmploye: data?.actifEmploye === true,
          journeeId   : data?.journeeId   ?? null,
          heure       : data?.heure       ?? null,
        });
      };

      const timer = setTimeout(() => resolve(defaultStatus), 3000);

      this.socket.on('pong_agent', handler);
      this.socket.emit('ping_agent', { employeId });

      // Nettoyage si l'Observable est unsubscribed avant la réponse
      return () => {
        if (!resolved) {
          clearTimeout(timer);
          this.socket.off('pong_agent', handler);
        }
      };
    });
  }

  // ─── Observables spécialisés ──────────────────────────────────────────────
  onCapturePrise()   : Observable<any> { return this.listenToNotifications('capture_prise');           }
  onNouvelleAlerte() : Observable<any> { return this.listenToNotifications('nouvelle_alerte');         }
  onActiviteSouris() : Observable<any> { return this.listenToNotifications('activite_souris');         }
  onAgentStatut()    : Observable<any> { return this.listenToNotifications('agent_statut');            }
  onAgentPret()      : Observable<any> { return this.listenToNotifications('agent_pret');              }
  onAgentConnecte()  : Observable<any> { return this.listenToNotifications('agent_connecte');          }
  onNettoyagePauses(): Observable<any> { return this.listenToNotifications('nettoyer_pauses_employe'); }
}