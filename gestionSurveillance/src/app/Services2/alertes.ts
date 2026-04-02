import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class Alertes {

  private readonly apiUrl = 'http://localhost:1337/api/alertes';

  constructor(private http: HttpClient) {}

   private httpOptions = {
    headers: new HttpHeaders({ 'Content-Type': 'application/json' })
  };

  getAlertes(): Observable<any[]> {
    // Construction de l'URL avec un populate sélectif
    // On évite 'compte' en listant explicitement les champs voulus pour l'employé
    const params = [
      'sort=timestamp:desc',
      'populate[journee][populate][employe][fields][0]=nomComplet',
      // Ajoutez d'autres champs si nécessaire, ex: [fields][1]=photo
    ].join('&');
  
    const url = `${this.apiUrl}?${params}`;
  
    return this.http.get<{ data: any[] }>(url).pipe(
      map(res => res.data)
    );
  }

  getAlertesNonLues(): Observable<any[]> {
    // Construction de l'URL propre avec filtrage et populate sélectif
    const params = [
      'filters[Lu][$eq]=false',
      'sort=timestamp:desc', // Optionnel : pour avoir les plus récentes en haut
      'populate[journee][populate][employe][fields][0]=nomComplet'
    ].join('&');
  
    const url = `${this.apiUrl}?${params}`;
  
    return this.http.get<{ data: any[] }>(url).pipe(
      map(res => res.data ?? [])
    );
  }

  setLu(idOrDocumentId: number | string): Observable<any> {
    return this.http.put(`${this.apiUrl}/${idOrDocumentId}`, { data: { Lu: true } }, this.httpOptions);
  }

}
