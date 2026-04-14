import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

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

  // =========================
  // EMPLOYES
  // =========================

  getAll(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}?populate=*`);
  }

  getById(id: string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/${id}?populate=compte`);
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
        compte: userId,
        type_conge: emp.type_conge
      }
    };

    return this.http.post(this.apiUrl, payload, this.httpOptions);
  }

  updateEmploye(empId: any, data: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/${empId}`, { data }, this.httpOptions);
  }

  deleteEmploye(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`, this.httpOptions);
  }

  // =========================
  // AUTH (FIXED)
  // =========================

  createUser(userData: any): Observable<any> {
    return this.http.post(
      'http://localhost:1337/api/auth/local/register',
      {
        username: userData.username,
        email: userData.email,
        password: userData.password
      }
    );
  }

  deleteUser(userId: number): Observable<any> {
    return this.http.delete(`http://localhost:1337/api/users/${userId}`);
  }

  // =========================
  // ADMIN USERS
  // =========================

  GetAdmin(): Observable<any[]> {
    const url = `http://localhost:1337/api/users?filters[fonction][$eq]=Admin&populate=*`;
    return this.http.get<any[]>(url);
  }

  // =========================
  // EMAIL / PHONE CHECK
  // =========================

  checkEmailExists(email: string): Observable<boolean> {
    return this.http.get<any>(`${this.apiUrl}?filters[email][$eq]=${email}`).pipe(
      map(res => res.data.length > 0)
    );
  }

  checkPhoneExists(phone: string): Observable<boolean> {
    return this.http.get<any>(`${this.apiUrl}?filters[phone][$eq]=${phone}`).pipe(
      map(res => res.data.length > 0)
    );
  }

  // =========================
  // JOURNEES
  // =========================

  GetJourneesduJour(debutISO: string, finISO: string): Observable<any[]> {
    const url =
      `http://localhost:1337/api/journees` +
      `?filters[dateDebut][$gte]=${debutISO}` +
      `&filters[dateDebut][$lte]=${finISO}` +
      `&populate[pauses][fields][0]=DateDebut` +
      `&populate[pauses][fields][1]=dateFin` +
      `&populate[pauses][fields][2]=statut` +
      `&populate[employe][fields][0]=nomComplet` +
      `&populate[employe][fields][1]=id` +
      `&pagination[pageSize]=200` +
      `&sort=dateDebut:asc`;

    return this.http.get<{ data: any[] }>(url).pipe(
      map(res => res.data ?? [])
    );
  }

  // =========================
  // SOLDES (CONGÉ)
  // =========================

  getSoldes(): Observable<any> {
    return this.http.get<any>('http://localhost:1337/api/type-conges');
  }

  createSoldeInitial(employeId: number, soldeData: any): Observable<any> {
    const payload = {
      data: {
        paye: soldeData.paye,
        maladie: soldeData.maladie,
        sans_solde: soldeData.sans_solde,
        employe: employeId
      }
    };

    return this.http.post(
      'http://localhost:1337/api/type-conges',
      payload,
      this.httpOptions
    );
  }

  updateSolde(soldeId: any, soldeData: any): Observable<any> {
    return this.http.put(
      `http://localhost:1337/api/type-conges/${soldeId}`,
      { data: soldeData },
      this.httpOptions
    );
  }

  deleteSolde(soldeId: any): Observable<any> {
    return this.http.delete(
      `http://localhost:1337/api/type-conges/${soldeId}`,
      this.httpOptions
    );
  }

  // =========================
  // UTIL
  // =========================

  private generateUniqueId(): string {
    return 'EMP-' + Date.now().toString();
  }
  getEmployeByEmail(email: string): Observable<any> {
  return this.http.get<any>(
    `http://localhost:1337/api/employes?filters[compte][email][$eq]=${email}&populate=*`
  ).pipe(
    map((response: any) => {
      const employes = response.data;
      return employes.length > 0 ? employes[0] : null;
    })
  );
}
}