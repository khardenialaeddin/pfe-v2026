import { Injectable } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class SocketService {

  private socket: Socket;
  private readonly url: string = 'http://localhost:1337';

  constructor() {
    this.socket = io(this.url);
  }

  emitNotification(event: string, data: any) {
    this.socket.emit(event, data);
  }

  listenToNotifications(event: string): Observable<any> {
    return new Observable((subscriber) => {
      this.socket.on(event, (data) => {
        subscriber.next(data);
      });
    });
  }

}
