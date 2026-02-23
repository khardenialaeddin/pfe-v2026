import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class LoginService {

  private authUrl = 'http://localhost:1337/api/auth/local';

  constructor(private http: HttpClient) {}

  login(email: string, password: string): Observable<any> {
    const credentials = {
      identifier: email,
      password: password
    };

    return this.http.post<any>(this.authUrl, credentials);
  }




}
