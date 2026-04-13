import { Injectable, OnDestroy } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable, Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SocketService implements OnDestroy {

  private socket: Socket;
  private readonly url = 'http://localhost:1337';
  private _listeners  = new Map<string, Observable<any>>();
  private _destroy$   = new Subject<void>();

  constructor() {
    this.socket = io(this.url, {
      transports          : ['websocket', 'polling'],
      reconnection        : true,
      reconnectionDelay   : 3000,
      reconnectionAttempts: Infinity,
    });
    this.socket.on('connect',       () => console.log('🔌 Socket connecté'));
    this.socket.on('disconnect',    () => console.warn('⚠️ Socket déconnecté'));
    this.socket.on('connect_error', (e: any) => console.error('❌ Socket:', e.message));
  }

  ngOnDestroy(): void {
    this._destroy$.next();
    this._destroy$.complete();
    this.socket.disconnect();
  }

  // ── Émettre ───────────────────────────────────────────────
  emitNotification(event: string, data: any): void {
    if (!this.socket.connected) return;
    this.socket.emit(event, data);
  }

  // ── Écouter (cache — 1 listener par event) ───────────────
  listenToNotifications(event: string): Observable<any> {
    if (this._listeners.has(event)) return this._listeners.get(event)!;
    const obs = new Observable(sub => {
      const h = (d: any) => sub.next(d);
      this.socket.on(event, h);
      return () => { this.socket.off(event, h); this._listeners.delete(event); };
    });
    this._listeners.set(event, obs);
    return obs;
  }

  // ════════════════════════════════════════════════════════
  //   LAUNCHER (localhost:9999)
  // ════════════════════════════════════════════════════════

  /** Vérifie si le launcher tourne → agent installé */
  pingLauncher(): Observable<any> {
    return new Observable(obs => {
      fetch('http://localhost:9999/ping')
        .then(r => r.json())
        .then(d => { obs.next(d); obs.complete(); })
        .catch(() => obs.error('launcher_absent'));
    });
  }

  /** Lance IOWatch-Agent.exe via le launcher */
  lancerAgentViaLauncher(): Observable<any> {
    return new Observable(obs => {
      fetch('http://localhost:9999/lancer')
        .then(r => r.json())
        .then(d => { obs.next(d); obs.complete(); })
        .catch(() => obs.error('launcher_absent'));
    });
  }

  /** Tue le processus agent via le launcher (dernier recours) */
  arreterAgentViaLauncher(): Observable<any> {
    return new Observable(obs => {
      fetch('http://localhost:9999/arreter')
        .then(r => r.json())
        .then(d => { obs.next(d); obs.complete(); })
        .catch(() => obs.error('launcher_absent'));
    });
  }

  // ════════════════════════════════════════════════════════
  //   COMMANDES AGENT (via Socket.IO → Strapi → agent)
  // ════════════════════════════════════════════════════════

  /** Pointage arrivée → démarrer surveillance */
  demarrerAgent(employeId: number, journeeId: number): void {
    this.socket.emit('demarrer_agent', { employeId, journeeId, heure: new Date().toLocaleTimeString() });
  }

  /** Pointage sortie → arrêter surveillance */
  arreterAgent(employeId: number): void {
    this.socket.emit('arreter_agent', { employeId, heure: new Date().toLocaleTimeString() });
  }

  /** ✅ Demander à l'agent d'afficher sa fenêtre */
  ouvrirConsoleAgent(employeId: number): void {
    this.socket.emit('show_console', { employeId });
  }

  /** ✅ Demander à l'agent de se fermer proprement */
  fermerAgent(employeId: number): void {
    this.socket.emit('fermer_agent', { employeId });
  }

  /** Demander une capture manuelle */
  demanderCapture(employeId: number): void {
    this.socket.emit('demande_capture', { employeId });
  }

  /** Nettoyer les pauses en attente au pointage sortie */
  nettoyerPausesSortie(employeId: number, journeeId: number): void {
    this.socket.emit('pointage_sortie_nettoyage_pauses', {
      employeId, journeeId, dateAction: new Date().toISOString()
    });
  }

  // ════════════════════════════════════════════════════════
  //   PING AGENT (socket round-trip)
  // ════════════════════════════════════════════════════════

  pingAgent(employeId: number): Observable<{
    employeId: number; installe: boolean; connecte: boolean;
    actifEmploye: boolean; en_pause: boolean;
    journeeId: number | null; heure: string | null;
  }> {
    const def = { employeId, installe: false, connecte: false,
                  actifEmploye: false, en_pause: false, journeeId: null, heure: null };

    return new Observable(sub => {
      let done = false;
      const resolve = (r: typeof def) => {
        if (done) return; done = true;
        clearTimeout(timer); this.socket.off('pong_agent', handler);
        sub.next(r); sub.complete();
      };
      const handler = (data: any) => {
        if (Number(data?.employeId) !== Number(employeId)) return;
        resolve({
          employeId,
          installe    : data?.installe     === true,
          connecte    : data?.connecte     === true,
          actifEmploye: data?.actifEmploye === true,
          en_pause    : data?.en_pause     === true,
          journeeId   : data?.journeeId    ?? null,
          heure       : data?.heure        ?? null,
        });
      };
      const timer = setTimeout(() => resolve(def), 3000);
      this.socket.on('pong_agent', handler);
      this.socket.emit('ping_agent', { employeId });
      return () => { if (!done) { clearTimeout(timer); this.socket.off('pong_agent', handler); } };
    });
  }

  // ════════════════════════════════════════════════════════
  //   OBSERVABLES 
  // ════════════════════════════════════════════════════════

  onCapturePrise()      : Observable<any> { return this.listenToNotifications('capture_prise');           }
  onNouvelleAlerte()    : Observable<any> { return this.listenToNotifications('nouvelle_alerte');         }
  onActiviteSouris()    : Observable<any> { return this.listenToNotifications('activite_souris');         }
  onAgentStatut()       : Observable<any> { return this.listenToNotifications('agent_statut');            }
  onAgentPret()         : Observable<any> { return this.listenToNotifications('agent_pret');              }
  onAgentConnecte()     : Observable<any> { return this.listenToNotifications('agent_connecte');          }
  onNettoyagePauses()   : Observable<any> { return this.listenToNotifications('nettoyer_pauses_employe'); }
  onNouveauMessage()    : Observable<any> { return this.listenToNotifications('nouvelle_message');        }
  /**  Reçu quand l'agent refuse de se fermer (surveillance active) */
  onFermetureBloquee()  : Observable<any> { return this.listenToNotifications('fermeture_bloquee');       }
  /**  Reçu quand l'agent se ferme proprement */
  onAgentFerme()        : Observable<any> { return this.listenToNotifications('agent_ferme');             }
}