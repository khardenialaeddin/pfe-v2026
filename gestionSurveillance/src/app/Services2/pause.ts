import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class Pause {
  
    private apiUrl = 'http://localhost:1337/api/pauses';
    private soldUrl = 'http://localhost:1337/api/soldes-pauses';

  constructor(private http: HttpClient) {}

  // GET toutes les pauses
  getPauses(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}?populate=*`);
  }

  // GET pause par ID
  getPauseById(id: number | string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/${id}?populate=*`);
  }

  // GET pauses par journée
  getPausesByJournee(journeeId: number | string): Observable<any> {
    return this.http.get<any>(
      `${this.apiUrl}?filters[journee][id][$eq]=${journeeId}&populate=*`
    );
  }

  // POST créer une pause
  createPause(data: any): Observable<any> {
    return this.http.post<any>(this.apiUrl, { data });
  }


  // PUT approuver une pause
  approuverPause(id: number | string): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/${id}`, {
      data: { statut: 'Approuvé' }
    });
  }

  // PUT refuser une pause
  refuserPause(id: number | string): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/${id}`, {
      data: { statut: 'Refusé' }
    });
  }

  
updatePause(id: number | string, data: any): Observable<any> {
  return this.http.put<any>(`${this.apiUrl}/${id}`, { data });
}


  getSoldeByJournee(employeId: number | string): Observable<any> {
    return this.http.get<any>(
      `${this.soldUrl}?filters[journee][id][$eq]=${employeId}&populate=*`
    );
  }

  updateSolde(id: number | string, data: any): Observable<any> {
    return this.http.put<any>(`${this.soldUrl}/${id}`, { data });
  }

}
