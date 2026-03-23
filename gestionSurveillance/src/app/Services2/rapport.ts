import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class Rapport {

  
   private apiUrl = 'http://localhost:1337/api/rapports';
   private ligneApiUrl = 'http://localhost:1337/api/ligne-rapports';

  constructor(private http: HttpClient) {}

  // GET tous les rapports
  getRapports(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}?populate=*`);
  }

  // GET rapport par ID
getRapportById(id: number | string): Observable<any> {
  return this.http.get<any>(
    `${this.apiUrl}/${id}?populate[ligne_rapports][populate][projet][fields][0]=id&populate[ligne_rapports][populate][projet][fields][1]=titre&populate[ligne_rapports][populate][projet][fields][2]=description`
  );
}
  // GET rapports par employé
  getRapportsByEmploye(employeId: number | string): Observable<any> {
    return this.http.get<any>(
      `${this.apiUrl}?filters[employe][id][$eq]=${employeId}&populate=*`
    );
  }

  // GET rapports par journée
  getRapportsByJournee(journeeId: number | string): Observable<any> {
    return this.http.get<any>(
      `${this.apiUrl}?filters[journee][id][$eq]=${journeeId}&populate=*`
    );
  }

  // POST créer un rapport
  createRapport(data: any): Observable<any> {
    return this.http.post<any>(this.apiUrl, { data });
  }

  // PUT mettre à jour un rapport
  updateRapport(id: number | string, data: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/${id}`, { data });
  }

  // DELETE supprimer un rapport
  deleteRapport(id: number | string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/${id}`);
  }

  // ==================== LIGNE RAPPORT ====================

  createLigneRapport(data: any): Observable<any> {
    return this.http.post<any>(this.ligneApiUrl, { data });
  }

  updateLigneRapport(id: number | string, data: any): Observable<any> {
    return this.http.put<any>(`${this.ligneApiUrl}/${id}`, { data });
  }

  deleteLigneRapport(id: number | string): Observable<any> {
    return this.http.delete<any>(`${this.ligneApiUrl}/${id}`);
  }

  getLignesByRapport(rapportId: number | string): Observable<any> {
    return this.http.get<any>(
      `${this.ligneApiUrl}?filters[rapport][id][$eq]=${rapportId}&populate=*`
    );
  }
  
  getLignesByProjet(projetId: number | string, employeId: number | string): Observable<any> {
  return this.http.get<any>(
    `${this.ligneApiUrl}?filters[projet][id][$eq]=${projetId}&filters[rapport][journee][employe][id][$eq]=${employeId}&populate=*&sort=createdAt:desc`
  );
}


getAllLignesRapports(): Observable<any> {
  return this.http.get<any>(
    `${this.ligneApiUrl}?populate[projet][fields][0]=id&populate[projet][fields][1]=titre&populate[rapport][populate][journee][populate][employe][fields][0]=id&populate[rapport][populate][journee][populate][employe][fields][1]=nomComplet&populate[rapport][fields][0]=DateRapport&pagination[pageSize]=1000`
  );
}

}
