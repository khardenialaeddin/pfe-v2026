import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class Journee {

  private apiUrl =  'http://localhost:1337/api/journees';

   private httpOptions = {
    headers: new HttpHeaders({
      'Content-Type': 'application/json'
    })
  };

  constructor(private http: HttpClient) { }

  // ===== LIRE TOUTES LES JOURNÉES =====
  getJournees(): Observable<any[]> {
    return this.http.get<any>(`${this.apiUrl}?populate=*`).pipe(
      map(res => res.data)
    );
  }

 getJourneesByEmployeAndPeriode(employeId: number, debut: string, fin: string): Observable<any> {
  return this.http.get<any>(
    `${this.apiUrl}?filters[employe][id][$eq]=${employeId}&filters[dateDebut][$gte]=${debut}&filters[dateDebut][$lte]=${fin}&populate=*`
  );
}


getTodayPointage(employeId: number, dateIso: string): Observable<any> {
  const dateDebut = `${dateIso}T00:00:00.000Z`;
  const dateFin = `${dateIso}T23:59:59.999Z`;
  const filter = `filters[employe][id][$eq]=${employeId}&filters[dateDebut][$gte]=${dateDebut}&filters[dateDebut][$lte]=${dateFin}`;
  return this.http.get<any>(`${this.apiUrl}?${filter}&populate=*`).pipe(
    map(res => res.data[0] ?? null)
  );
}

  // ===== LIRE UNE JOURNÉE PAR ID =====
  getJourneeById(id: string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/${id}?populate=*`).pipe(
      map(res => res.data)
    );
  }

  // ===== CRÉER UNE JOURNÉE (Pointage Entrée) =====
  createJournee(data: any): Observable<any> {
    return this.http.post<any>(this.apiUrl, { data });
  }

  // ===== METTRE À JOUR (Pointage Sortie / Modif) =====
  updateJournee(id: string, data: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/${id}`, { data });
  }

  // ===== SUPPRIMER =====
  deleteJournee(id: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/${id}`);
  }
  // ====== pause ========

  getSoldesPause(): Observable<any> {
  return this.http.get<any>('http://localhost:1337/api/soldes-pauses'); // GET all soldes
}



createSoldePauseInitial(journeeID: number, soldeData: any): Observable<any> {
  const soldeUrl = 'http://localhost:1337/api/soldes-pauses';
  const payload = {
    data: {                         
      pauseRapide: soldeData.pauseRapide,
      PauseDejeuner: soldeData.PauseDejeuner,
      Autre: soldeData.Autre,
      journee: journeeID           
    }
  };
  return this.http.post(soldeUrl, payload, this.httpOptions);
}

// Dans employe.service.ts
updateSoldePause(soldeId: any, soldeData: any): Observable<any> {
  const soldeUrl = `http://localhost:1337/api/soldes-pauses/${soldeId}`;
  
  const payload = {
    data: soldeData 
  };
  return this.http.put(soldeUrl, payload, this.httpOptions);
}

 deleteSoldePause(soldeId: any): Observable<any> {
  return this.http.delete(`http://localhost:1337/api/soldes-pauses/${soldeId}`, this.httpOptions); 
  }

}
