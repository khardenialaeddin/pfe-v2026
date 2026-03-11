import { HttpClient } from '@angular/common/http';
import { HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs/internal/Observable';
import { Projet } from '../../../src/app/Models/Projet';

@Injectable({
  providedIn: 'root',
})
export class Projects {
  
   private httpOptions = {
    headers: new HttpHeaders({
      'Content-Type': 'application/json'
    })
  };

   private apiUrl = 'http://localhost:1337/api/projets';

  constructor(private http: HttpClient) {}

  GetAll(): Observable<any> {
    return this.http.get<any>('http://localhost:1337/api/projets?populate=*'); // GET all
  }


  addProject(projet: Projet): Observable<any> {
    const dateObj = new Date(projet.datelimite);
  const dateFormatted = dateObj.toISOString().split('T')[0];

    const payload = {
      data: {
        idprojet: this.generateUniqueId(),
        titre: projet.titre,
        description: projet.description,
        datelimite: dateFormatted
      }
    };
    return this.http.post(this.apiUrl, payload, this.httpOptions);
  }


   deleteProjet(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`, this.httpOptions);
  }

 updateProject(documentId: string, data: any): Observable<any> {
  return this.http.put(`${this.apiUrl}/${documentId}`, { data });
}


  private generateUniqueId(): string {
    return 'PRJ-' + Date.now().toString();
  }



}
