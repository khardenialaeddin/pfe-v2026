import { Injectable } from '@angular/core';
import emailjs from '@emailjs/browser';
import { from, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class MailService {
  
sendAccountEmail(email: string, nomComplet: string, password: string): Observable<any> {
    const templateParams = {
      nom: nomComplet,
      email: email,
      password: password 
    };

    return from(
      emailjs.send(
        "service_fn1qc2u", 
        "template_g6dz7ui", 
        templateParams, 
        "CtMD7SQe-Pbs-vcth" 
      )
    );
}
  


}
