import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class Settings {

   private baseUrl = 'http://localhost:1337/api/settings';

  constructor(private http: HttpClient) {}


  private httpOptions = {
    headers: new HttpHeaders({ 'Content-Type': 'application/json' })
  };

  getSettings() {
    return this.http.get(`${this.baseUrl}?populate=*`);
  }

  updateSettings(documentId: string, payload: any) {
    return this.http.put(
      `${this.baseUrl}/${documentId}`,
      { data: payload },
      this.httpOptions
    );
  }
  
}
