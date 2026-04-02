import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class MessageService {
  
  private baseUrl = 'http://localhost:1337/api';

  constructor(private http: HttpClient) {}

  private httpOptions = {
    headers: new HttpHeaders({ 'Content-Type': 'application/json' })
  };

  createMessage(data: any): Observable<any> {
  return this.http.post(`${this.baseUrl}/messages`, { data: data }, this.httpOptions);
  }

  createDestinataireMessage(data: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/destinataire-messages`, { data }, this.httpOptions);
  }

  getMessagesByDestinataire(userId: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/destinataire-messages?filters[destinataire][id][$eq]=${userId}&populate[message][populate]=expediteur`, this.httpOptions);
  }

  setLu(idOrDocumentId: number | string): Observable<any> {
    return this.http.put(`${this.baseUrl}/destinataire-messages/${idOrDocumentId}`, { data: { estLu: true } }, this.httpOptions);
  }

  deleteDestinataireMessage(idOrDocumentId: number | string): Observable<any> {
  return this.http.delete(
    `${this.baseUrl}/destinataire-messages/${idOrDocumentId}`,
    this.httpOptions
  );
}


}