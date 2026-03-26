import { Injectable } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SocketService {

  private socket: Socket;

  private readonly url: string = 'http://localhost:1337';


  constructor() {
    this.socket = io(this.url, {
      transports          : ['websocket', 'polling'],
      reconnection        : true,
      reconnectionDelay   : 3000,
      reconnectionAttempts: 10
    });

    this.socket.on('connect',       () => console.log('🔌 Socket connecté'));
    this.socket.on('disconnect',    () => console.warn('⚠️ Socket déconnecté'));
    this.socket.on('connect_error', (err: any) => console.error('❌ Erreur socket:', err.message));
  }

  emitNotification(event: string, data: any) {
    this.socket.emit(event, data);
  }


  listenToNotifications(event: string): Observable<any> {
    return new Observable((subscriber) => {
      this.socket.on(event, (data) => subscriber.next(data));
      return () => this.socket.off(event);
    });
  }

  demarrerAgent(employeId: number,journeeId:number) {
    this.socket.emit('demarrer_agent', {
      employeId,
      journeeId,
      heure: new Date().toLocaleTimeString()
    });
  }

  arreterAgent(employeId: number) {
    this.socket.emit('arreter_agent', {
      employeId,
      heure: new Date().toLocaleTimeString()
    });
  }

  demanderCapture(employeId: number) {
    this.socket.emit('demande_capture', { employeId });
  }

  nettoyerPausesSortie(employeId: number) {
    this.socket.emit('pointage_sortie_nettoyage_pauses', { 
      employeId,
      dateAction: new Date().toISOString()
    });
  }

  onNettoyagePauses(): Observable<any> {
    return this.listenToNotifications('nettoyer_pauses_employe');
  }

  onCapturePrise()    : Observable<any> { return this.listenToNotifications('capture_prise');    }
  onNouvelleAlerte()  : Observable<any> { return this.listenToNotifications('nouvelle_alerte');  }
  onActiviteSouris()  : Observable<any> { return this.listenToNotifications('activite_souris');  }
  onAgentStatut()     : Observable<any> { return this.listenToNotifications('agent_statut');     }


 
pingAgent(employeId: number): Observable<boolean> {
  return new Observable((subscriber) => {
    const timeout = setTimeout(() => {
      this.socket.off('pong_agent', handler);
      subscriber.next(false);
      subscriber.complete();
    }, 3000);

    const handler = (data: any) => {
      const same = Number(data?.employeId) === Number(employeId);
      const ok   = same && data?.actif === true;
      clearTimeout(timeout);
      this.socket.off('pong_agent', handler);
      subscriber.next(ok);
      subscriber.complete();
    };

    this.socket.on('pong_agent', handler);
    this.socket.emit('ping_agent', { employeId });
  });
}

onAgentPret()     : Observable<any> { return this.listenToNotifications('agent_pret');     }
onAgentConnecte() : Observable<any> { return this.listenToNotifications('agent_connecte'); }


}
