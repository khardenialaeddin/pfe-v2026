import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, switchMap, Observable, of } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class Alertes {

  private readonly apiUrl     = 'http://localhost:1337/api/alertes';
  private readonly captureUrl = 'http://localhost:1337/api/captures';
  private readonly sourisUrl  = 'http://localhost:1337/api/souris-activities';

  constructor(private http: HttpClient) {}

  private httpOptions = {
    headers: new HttpHeaders({ 'Content-Type': 'application/json' })
  };

  // ─── Helpers date UTC local ────────────────────────────────────────────────
  private _getDebutFinJourISO(): { debutISO: string; finISO: string } {
    const debut = new Date();
    debut.setHours(0, 0, 0, 0); 

    const fin = new Date();
    fin.setHours(23, 59, 59, 999); 

    return {
      debutISO: debut.toISOString(), 
      finISO: fin.toISOString()
    };
  }

  // ─── Alertes ──────────────────────────────────────────────────────────────

  getAlertes(): Observable<any[]> {
    const url = `${this.apiUrl}?sort=createdAt:desc`
      + `&pagination[pageSize]=100`
      + `&populate[journee][populate][employe][fields][0]=nomComplet`
      + `&populate[journee][populate][employe][fields][1]=id`;
    return this.http.get<{ data: any[] }>(url).pipe(map(res => res.data ?? []));
  }

  getAlertesNonLues(): Observable<any[]> {
    const url = `${this.apiUrl}?filters[Lu][$eq]=false`
      + `&sort=createdAt:desc`
      + `&populate[journee][populate][employe][fields][0]=nomComplet`;
    return this.http.get<{ data: any[] }>(url).pipe(map(res => res.data ?? []));
  }

  setLu(idOrDocumentId: number | string): Observable<any> {
    return this.http.put(
      `${this.apiUrl}/${idOrDocumentId}`,
      { data: { Lu: true } },
      this.httpOptions
    );
  }

  // ─── Captures ─────────────────────────────────────────────────────────────

 getCapturesByEmploye(employeId: number): Observable<any[]> {
  const { debutISO, finISO } = this._getDebutFinJourISO();

  const baseFilters = `?filters[journee][employe][id][$eq]=${employeId}`
    + `&filters[createdAt][$gte]=${debutISO}`
    + `&filters[createdAt][$lte]=${finISO}`;

  const urlCount = `${this.captureUrl}${baseFilters}`
    + `&pagination[pageSize]=1`
    + `&pagination[page]=1`
    + `&pagination[withCount]=true`;

  return this.http.get<{ data: any[]; meta: any }>(urlCount).pipe(
    switchMap(countRes => {
      const total     = countRes.meta?.pagination?.total ?? 0;
      if (total === 0) return of([]);

      const pageSize  = 100;
      const nbPages   = Math.ceil(total / pageSize);

      const appels = Array.from({ length: nbPages }, (_, i) => {
        const url = `${this.captureUrl}${baseFilters}`
          + `&sort=createdAt:desc`
          + `&pagination[pageSize]=${pageSize}`
          + `&pagination[page]=${i + 1}`;
        return this.http.get<{ data: any[] }>(url).pipe(
          map(res => res.data ?? [])
        );
      });

      return new Observable<any[]>(observer => {
        Promise.all(
          appels.map(appel => appel.toPromise())
        ).then(results => {
          const toutes = (results as any[][]).flat().map(cap => this._normaliserCapture(cap));
          observer.next(toutes);
          observer.complete();
        }).catch(err => observer.error(err));
      });
    })
  );
}

  // ✅ Dernière capture — sans filtre date
  getDerniereCapture(employeId: number): Observable<any> {
    const url = `${this.captureUrl}`
      + `?filters[journee][employe][id][$eq]=${employeId}`
      + `&sort=createdAt:desc`
      + `&pagination[pageSize]=1`
      + `&pagination[page]=1`;

    return this.http.get<{ data: any[] }>(url).pipe(
      map(res => {
        const cap = res.data?.[0] ?? null;
        return cap ? this._normaliserCapture(cap) : null;
      })
    );
  }

  private _normaliserCapture(cap: any): any {
    return {
      ...cap,
      dateCapture     : cap.dateCapture      ?? cap.createdAt,
      tauxSimilarite  : cap.tauxSimilarite   ?? 0,
      alerteSimilarite: cap.alerteSimilarite ?? false,
      raison          : cap.raison           ?? '--'
    };
  }

  // ─── Activités souris ─────────────────────────────────────────────────────

  getActivitesSourisByEmploye(employeId: number): Observable<any[]> {
    const url = `${this.sourisUrl}`
      + `?filters[journee][employe][id][$eq]=${employeId}`
      + `&sort=createdAt:desc`
      + `&pagination[pageSize]=20`;
    return this.http.get<{ data: any[] }>(url).pipe(
      map(res => (res.data ?? []).map(act => this._normaliserSouris(act)))
    );
  }

  // ✅ Dernière activité souris — normalisée
  getDerniereActiviteSouris(employeId: number): Observable<any> {
    const url = `${this.sourisUrl}`
      + `?filters[journee][employe][id][$eq]=${employeId}`
      + `&sort=createdAt:desc`
      + `&pagination[pageSize]=1`
      + `&pagination[page]=1`;

    return this.http.get<{ data: any[] }>(url).pipe(
      map(res => {
        const act = res.data?.[0] ?? null;
        return act ? this._normaliserSouris(act) : null;
      })
    );
  }

  private _normaliserSouris(act: any): any {
    return {
      ...act,
      positionX      : act.positionX       ?? act.position_x ?? act.x ?? null,
      positionY      : act.positionY       ?? act.position_y ?? act.y ?? null,
      inactive       : act.inactive        ?? act.inactif    ?? false,
      dureeInactivite: act.dureeInactivite ?? act.duree_inactivite ?? 0,
      mouvements     : act.mouvements      ?? 0,
      timestamp      : act.timestamp       ?? act.createdAt
    };
  }
}