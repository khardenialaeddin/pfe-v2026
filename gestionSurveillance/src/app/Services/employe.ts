import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs/internal/Observable';
import { Employe } from '../Models/Employe';

@Injectable({
  providedIn: 'root',
})
export class EmployeService {

   private apiUrl = 'http://localhost:1337/api/employes';

    private httpOptions = {
    headers: new HttpHeaders({
      'Content-Type': 'application/json'
    })
  };
  
  constructor(private http: HttpClient) {}

  GetAll(): Observable<any> {
    return this.http.get<any>('http://localhost:1337/api/employes?populate=compte'); // GET all
  }
  

  getById(id: string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/${id}?populate=compte`); // GET by ID
  }


  createUser(userData: any): Observable<any> {
  return this.http.post('http://localhost:1337/api/users', userData, this.httpOptions);
}

   addEmploye(emp: any, userId: number): Observable<any> {
  const payload = {
    data: {
      matricule: this.generateUniqueId(),
      nomComplet: emp.nomComplet,
      departement: emp.departement,
      localisation: emp.localisation,
      poste: emp.poste,
      statut: emp.statut,
      phone: emp.phone,
      compte: userId 
    }
  };
  return this.http.post(this.apiUrl, payload, this.httpOptions);
}
  
  
     deleteEmploye(id: string): Observable<any> {
      return this.http.delete(`${this.apiUrl}/${id}`, this.httpOptions);
    }

    deleteUser(userId: number): Observable<any> {
  return this.http.delete(`http://localhost:1337/api/users/${userId}`); 
  }
  
  
    private generateUniqueId(): string {
      return 'EMP-' + Date.now().toString();
    }
  
  

}
