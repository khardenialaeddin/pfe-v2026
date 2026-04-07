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

  GetAll(): Observable<any> {
    return this.http.get<any>('http://localhost:1337/api/employes?populate=*'); // GET all
  }

GetAdmin(): Observable<any[]> {
  const url = `http://localhost:1337/api/users?filters[fonction][$eq]=Admin&populate=*`;
  return this.http.get<any[]>(url, this.httpOptions);
}

  getEmployeByEmail(email: string): Observable<any> {
    return this.http.get<any>(`http://localhost:1337/api/employes?filters[compte][email][$eq]=${email}&populate=*`).pipe(
      switchMap((response: any) => {
        const employes = response.data;
        if (employes.length > 0) {
          return of(employes[0]); 
        } else {
          return of(null); 
        }
      })
    );
    
    }


GetJourneesduJour(debutISO: string, finISO: string): Observable<any[]> {
  const url = `http://localhost:1337/api/journees`
    + `?filters[dateDebut][$gte]=${debutISO}`
    + `&filters[dateDebut][$lte]=${finISO}`
    + `&populate[pauses][fields][0]=DateDebut`
    + `&populate[pauses][fields][1]=dateFin`
    + `&populate[pauses][fields][2]=statut`
    + `&populate[employe][fields][0]=nomComplet`
    + `&populate[employe][fields][1]=id`
    + `&pagination[pageSize]=200`  
    + `&sort=dateDebut:asc`;

  return this.http.get<{ data: any[] }>(url).pipe(
    map((res: any) => {
      console.log('🔍 Réponse brute Strapi journées:', res.data?.length, res.data?.[0]);
      return res.data ?? [];
    })
  );
}

  getById(id: string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/${id}?populate=compte`); // GET by ID
  }


  createUser(userData: any): Observable<any> {
  return this.http.post('http://localhost:1337/api/users', userData, this.httpOptions);
}

getSoldes(): Observable<any> {
  return this.http.get<any>('http://localhost:1337/api/type-conges'); // GET all soldes
}



createSoldeInitial(employeId: number, soldeData: any): Observable<any> {
  const soldeUrl = 'http://localhost:1337/api/type-conges';
  const payload = {
    data: {                         
      paye: soldeData.paye,
      maladie: soldeData.maladie,
      sans_solde: soldeData.sans_solde,
      employe: employeId           
    }
  };
  return this.http.post(soldeUrl, payload, this.httpOptions);
}

// Dans employe.service.ts
updateSolde(soldeId: any, soldeData: any): Observable<any> {
  const soldeUrl = `http://localhost:1337/api/type-conges/${soldeId}`;
  
  const payload = {
    data: soldeData 
  };
  return this.http.put(soldeUrl, payload, this.httpOptions);
}

 deleteSolde(soldeId: any): Observable<any> {
  return this.http.delete(`http://localhost:1337/api/type-conges/${soldeId}`, this.httpOptions); 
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
  
  
     deleteEmploye(id: string): Observable<any> {
      return this.http.delete(`${this.apiUrl}/${id}`, this.httpOptions);
    }

    deleteUser(userId: number): Observable<any> {
    return this.http.delete(`http://localhost:1337/api/users/${userId}`); 
  }
  
  
    private generateUniqueId(): string {
      return 'EMP-' + Date.now().toString();
    }
  
  checkEmailExists(email: string): Observable<boolean> {
  return this.http.get<any[]>(`${this.apiUrl}?filters[email][$eq]=${email}`).pipe(
    map(users => users.length > 0)
  );
}

checkPhoneExists(phone: string): Observable<boolean> {
  return this.http.get<any>(`${this.apiUrl}?filters[phone][$eq]=${phone}`).pipe(
    map(res => res.data.length > 0)
  );
}
  
updateEmploye(empId: any, Data: any): Observable<any> {
  const payload = {
    data: Data 
  };
  return this.http.put(`${this.apiUrl}/${empId}`, payload, this.httpOptions);
}

}
