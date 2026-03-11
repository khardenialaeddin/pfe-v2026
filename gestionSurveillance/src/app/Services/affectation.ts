import { HttpClient, HttpHeaders } from '@angular/common/http';
import id from '@angular/common/locales/extra/id';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class Affectation {
  private httpOptions = {
    headers: new HttpHeaders({
      'Content-Type': 'application/json',
    }),
  };

  private apiUrl = 'http://localhost:1337/api/affectations';

  constructor(private http: HttpClient) {}

  affecter(idProjet: string, idEmploye: string): Observable<any> {
    const payload = {
      data: {
        projet: Number(idProjet),
        employe: Number(idEmploye), 
      },
    };
    console.log("Données d'affectation envoyées :", payload);
    return this.http.post(this.apiUrl, payload, this.httpOptions);
  }

    getAll(): Observable<any> {
      return this.http.get('http://localhost:1337/api/affectations?populate=*');
    }

    getAffectationsByProject(idProjet: string): Observable<any> {
    return this.http.get(`${this.apiUrl}?filters[projet][id][$eq]=${idProjet}&populate=*`);
  }

   getAffectationsByEmp(idEmp: string | number): Observable<any> {
  return this.http.get(`${this.apiUrl}?filters[employe][id][$eq]=${idEmp}&populate=*`);
}

   deleteAffectationByProject(id: string): Observable<any> {
    return this.http.delete(  'http://localhost:1337/api/affectations/' + id, this.httpOptions);
  }

}

