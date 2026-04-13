import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable  } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class CongesService {

    private httpOptions = {
    headers: new HttpHeaders({
      'Content-Type': 'application/json',
    }),
  };

  private apiUrl = 'http://localhost:1337/api/conges?populate=*';

  constructor(private http: HttpClient) {}


 getConges() {
  return this.http.get(
    'http://localhost:1337/api/conges?populate=*&pagination[limit]=100&sort=createdAt:desc'
  );
}

  getCongesByEmploye(idemploye: any) {
    return this.http.get(`http://localhost:1337/api/conges?populate=*&filters[employe][id][$eq]=${idemploye}`);
  }

  createConge(data: any): Observable<any> {
    const token = localStorage.getItem('token');

    return this.http.post(
      'http://localhost:1337/api/conges',
      { data },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      }
    );
  }

  uploadJustificatif(congeId: number, file: File): Observable<any> {
    const token = localStorage.getItem('token');

    const formData = new FormData();
    formData.append('files', file);
    formData.append('ref', 'api::conge.conge');
    formData.append('refId', String(congeId));
    formData.append('field', 'justificatif');

    return this.http.post(
      'http://localhost:1337/api/upload',
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );
  }

updateConge(id: string | number, congeData: any): Observable<any> {
  return this.http.put(`http://localhost:1337/api/conges/${id}`, congeData, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${localStorage.getItem('token')}`
    }
  });
}

getCongesByStatut(statut: string): Observable<any> {
  return this.http.get<any>(
    `${this.apiUrl}?filters[statut][$eq]=${statut}&pagination[pageSize]=1000`
  );
}





}
