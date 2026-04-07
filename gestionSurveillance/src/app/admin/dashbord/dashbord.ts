import { isPlatformBrowser, CommonModule } from '@angular/common';
import {
  ChangeDetectorRef, Component, ElementRef, Inject,
  NgZone, OnDestroy, OnInit, PLATFORM_ID, ViewChild
} from '@angular/core';
import { Router } from '@angular/router';
import { GoogleMapsModule } from '@angular/google-maps';
import { EmployeService } from '../../Services/employe';
import { CongesService } from '../../Services/conges';
import { Pause } from '../../Services2/pause';
import { SocketService } from '../../Services2/socket-service';
import { Alertes } from '../../Services2/alertes';
import { Subscription } from 'rxjs';
import {
  Chart, LineController, LineElement, PointElement, LinearScale,
  CategoryScale, Filler, Tooltip, Legend, DoughnutController, ArcElement
} from 'chart.js';
import { CustomNotification } from '../../custom-notification/custom-notification';
import { MessageService } from '../../Services2/message';

Chart.register(
  LineController, LineElement, PointElement, LinearScale,
  CategoryScale, Filler, Tooltip, Legend, DoughnutController, ArcElement
);

// ─── Interface marker ─────────────────────────────────────────────────────────
interface MapMarkerData {
  position : google.maps.LatLngLiteral;
  label    : string;
  title    : string;
  couleur  : string;
  emps     : any[];
  actifs   : number;
  pauses   : number;
  inactifs : number;
}

@Component({
  selector: 'app-dashbord',
  // ✅ Importer GoogleMapsModule
  imports: [CommonModule, GoogleMapsModule,CustomNotification],
  templateUrl: './dashbord.html',
  styleUrl: './dashbord.css',
})
export class Dashbord implements OnInit, OnDestroy {

  user: any = {};

  // ─── Stats ────────────────────────────────────────────────────────────────
  totalEmployes    = 0;
  employesActifs   = 0;
  employesEnPause  = 0;
  employesInactifs = 0;
  demandesCongesEnAttente = 0;
  demandesPausesEnAttente = 0;
  alertesNonLuesCount = 0;
  messagesNonLuesCount = 0;
  messages: any[] = [];
  alertes: any[] = [];

  pausesEnAttente: any[] = [];
  toutesLesPauses: any[] = []; 


  // ─── ViewChildren charts ──────────────────────────────────────────────────
  @ViewChild('lineChart')  lineChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('donutChart') donutChartRef!: ElementRef<HTMLCanvasElement>;

  // ─── Charts ───────────────────────────────────────────────────────────────
  lineChartInstance  : Chart | null = null;
  donutChartInstance : Chart | null = null;

  donutLabels : string[] = [];
  donutData   : number[] = [];
  donutColors = ['#3b82f6','#22c55e','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#ec4899','#14b8a6'];
  private _historiqueHoraire: { heure: string; actifs: number; pauses: number; inactifs: number }[] = [];

  // ─── Google Maps ──────────────────────────────────────────────────────────
  mapLoading   = false;
  mapApiLoaded = false;

  // ✅ Options de la carte Google Maps
  mapCenter  : google.maps.LatLngLiteral = { lat: 34.0, lng: 9.0 };
  mapZoom    = 6;
  mapOptions : google.maps.MapOptions = {
    mapTypeId           : 'roadmap',
    zoomControl         : true,
    scrollwheel         : true,
    disableDefaultUI    : false,
    fullscreenControl   : true,
    streetViewControl   : false,
    mapTypeControl      : false,
    styles: [
      // Style épuré professionnel
      { featureType: 'water',      elementType: 'geometry',   stylers: [{ color: '#c9e8f5' }] },
      { featureType: 'landscape',  elementType: 'geometry',   stylers: [{ color: '#f5f5f0' }] },
      { featureType: 'road',       elementType: 'geometry',   stylers: [{ color: '#ffffff' }] },
      { featureType: 'road',       elementType: 'geometry.stroke', stylers: [{ color: '#e8e8e8' }] },
      { featureType: 'poi',        stylers: [{ visibility: 'off' }] },
      { featureType: 'transit',    stylers: [{ visibility: 'off' }] },
      { featureType: 'administrative.country', elementType: 'geometry.stroke', stylers: [{ color: '#b0bec5' }, { weight: 1.5 }] },
    ]
  };

  // ✅ Liste des markers à afficher
  mapMarkers: MapMarkerData[] = [];

  // Marker sélectionné pour la info window
  markerSelectionne : MapMarkerData | null = null;
  infoWindowOuverte = false;
  infoWindowPos     : google.maps.LatLngLiteral | null = null;

  // Cache géocodage
  private _geoCache: { [loc: string]: google.maps.LatLngLiteral } = {};

  sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;

    private titleInterval: any;
  private subscriptions: Subscription[] = [];



  // ─── Privé ────────────────────────────────────────────────────────────────
  private _allEmployes    : any[]          = [];
  private subs            : Subscription[] = [];
  private _refreshInterval: any;

  private resizeObserver: ResizeObserver | null = null;
  private resizePending = false;

  constructor(private messageService : MessageService,
    private router        : Router,
    private employeService: EmployeService,
    private congesService : CongesService,
    private PauseService  : Pause,
    private socketService : SocketService,
    private AlerteService : Alertes,
    private ngZone        : NgZone,
    private cdr           : ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const raw = localStorage.getItem('user');
      this.user = raw ? JSON.parse(raw) : null;
      if (!this.user) this.router.navigate(['/login']);
    }
  }

  // ─── Navigation ───────────────────────────────────────────────────────────
  ToEmployee()      { this.router.navigate(['/admin/employes']);      }
  ToConges()        { this.router.navigate(['/admin/conges']);        }
  toPauses()        { this.router.navigate(['/admin/pauses']);        }
  toProjets()       { this.router.navigate(['/admin/projets']);       }
  toNotifications() { this.router.navigate(['/admin/notifications']); }
  toSurveillance()  { this.router.navigate(['/admin/surveillance']);  }


  

  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      this.router.navigate(['/login']);
    }
  }

  toggleSidebar() {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    localStorage.setItem('sidebar_collapsed', String(this.sidebarCollapsed));
      this.ngOnInit();
      this.cdr.detectChanges();
   
  }

  getSidebarState(): boolean {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    }
    return false;
  }

  getinitials(nom: string): string {
    if (!nom) return '??';
    return nom.split(' ').map((n: any) => n[0]).join('').toUpperCase().slice(0, 2);
  }


  getTauxActivite(): number {
    if (!this.totalEmployes) return 0;
    return Math.round(((this.employesActifs + this.employesEnPause) / this.totalEmployes) * 100);
  }

  getDateActuelle(): string {
    return new Date().toLocaleDateString('fr-FR', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  }

  // ─── ngOnInit ─────────────────────────────────────────────────────────────
  @ViewChild('notif') notification!: CustomNotification
  ngOnInit() {
    setTimeout(() => {
      this.isReady = true;
      this.cdr.detectChanges();
    }, 10);

    if (!isPlatformBrowser(this.platformId)) return;
    this._chargerTout();
    this._ecouterSockets();
    this._refreshInterval = setInterval(() => {
      this._chargerTout();
    }, 30000);
  }

  ngAfterViewInit() {
    const mainContent = document.querySelector('.main-content');
  if (mainContent && !this.resizeObserver) {
    this.resizeObserver = new ResizeObserver(() => {
      if (this.resizePending) return;
      this.resizePending = true;
      requestAnimationFrame(() => {
        this.lineChartInstance?.resize();
        this.donutChartInstance?.resize();
        this.resizePending = false;
      });
    });
    this.resizeObserver.observe(mainContent);
  }
}


  ngOnDestroy() {
    this.subscriptions.forEach(s => s.unsubscribe());
    this.titleInterval && clearInterval(this.titleInterval);
    if (this._refreshInterval) clearInterval(this._refreshInterval);
    this.lineChartInstance?.destroy();
    this.donutChartInstance?.destroy();
    if (this.resizeObserver) this.resizeObserver.disconnect();
  }

  // ─── Chargement ───────────────────────────────────────────────────────────
  private _chargerTout() {
    this._chargerEmployes();
    this.chargerDemandesEnAttente();
    this.chargerDemandesPausesEnAttente();
    this.chargerNotifications();
  }

  private _chargerEmployes() {
    this.employeService.GetAll().subscribe({
      next: (res: any) => {
        this._allEmployes    = res.data ?? [];
        this.totalEmployes   = this._allEmployes.length;
        this.employesActifs  = this._allEmployes.filter(e => e.statut === 'Actif').length;
        this.employesEnPause = this._allEmployes.filter(e => e.statut === 'En pause').length;
        this.employesInactifs= this._allEmployes.filter(e => e.statut === 'Inactif').length;
        this.cdr.detectChanges();

        setTimeout(() => {
          localStorage.removeItem(`iowatch_historique_${new Date().toDateString()}`);
          this._initHistoriqueHoraire();
          this._creerDonutChart();
          this._chargerMarkersMap(); // ✅ charger les markers Google Maps
        }, 150);
      }
    });
  }

  // ✅ Charger les demandes de congés en attente

 chargerDemandesEnAttente() {
  this.congesService.getConges().subscribe({
    next: (res: any) => {
      console.log('📊 Statuts congés:', res.data?.map((c: any) => c.statut));

      this.demandesCongesEnAttente = (res.data ?? []).filter(
        (c: any) => c.statut?.trim() === 'En attente'
      ).length;

      console.log('📊 Compteur:', this.demandesCongesEnAttente);
    },
    error: (err) => console.error('❌ Erreur compteur congés:', err)
  });
}


//  Nouvelle méthode pour charger les demandes de pauses en attente

  chargerDemandesPausesEnAttente() {
    const raisonsPredefinies = [
      'toilettes', 'pause café', 'pause déjeuner', 'pause prière', 'pause cigarette'
    ];
    this.PauseService.getPauses().subscribe({
      next: (res: any) => {
        const toutes = res.data ?? [];

        // ✅ Stocker toutes les pauses pour le nettoyage socket
        this.toutesLesPauses = toutes;

        // ✅ Filtrer "Autre raison" en attente uniquement
        this.pausesEnAttente = toutes.filter((p: any) => {
          const raison = p.raison?.toLowerCase() ?? '';
          return !raisonsPredefinies.includes(raison) && p.statut === 'En attente';
        });

        // ✅ Badge = nombre réel
        this.demandesPausesEnAttente = this.pausesEnAttente.length;
      },
      error: (err) => console.error('❌ Pauses:', err)
    });
  }

  // ✅ Utilisé dans le HTML pour le badge sidebar pauses

  getPauseEnAttenteCount(): number {
    return this.demandesPausesEnAttente;
  }

  getCongesEnAttenteCount(): number {
    return this.demandesCongesEnAttente;
  }

// ✅ Utilisé dans le HTML pour le badge sidebar notifications 
get totalNotifications(): number {
    return this.alertesNonLuesCount + this.messagesNonLuesCount;
  }


  chargerNotifications(): void {
    if (!this.user?.id) return;


    this.messageService.getMessagesByDestinataire(this.user.id).subscribe({
      next: (res: any) => {
        this.messages = res.data ?? [];

        this.messagesNonLuesCount = this.messages.filter((m: any) => !m.estLu).length;
        this.cdr.detectChanges();
      }
    });

    this.AlerteService.getAlertesNonLues().subscribe({
      next: (data: any) => {
        this.alertesNonLuesCount = data?.length ?? 0;
        this.cdr.detectChanges();
      }
    });
  }


  // ─── Sockets ──────────────────────────────────────────────────────────────
  private _ecouterSockets() {
    
      // ── Alertes surveillance ──────────────────────────────────────────────
    const subAlerte =
      this.socketService.onNouvelleAlerte().subscribe((data) => {
        this.ngZone.run(() => {
          this.playNotificationSound();
          const titre = data.type === 'inactivite_souris'
            ? 'Inactivité Détectée' : 'Alerte Similarité';
          this.notification?.show(titre, `L'employé ${data.employeNom} : ${data.message}`);
          this.alertesNonLuesCount++;
          this.cdr.detectChanges();
        });
      });
    this.subscriptions.push(subAlerte);

     // ─── Réception des nouveaux messages (Chat/Contact) ─────────────────────────
    const subMessage = this.socketService.listenToNotifications('nouvelle_message').subscribe((data) => {
      this.ngZone.run(() => {

        this.playNotificationSound();
        this.flashTitle(`Nouveau message de ${data.employeNom}`);

        if (this.notification) {
          this.notification.show(
            'Nouveau Message reçu',
            `De ${data.employeNom} : "${data.sujet}"`
          );
        }
        this.messagesNonLuesCount++;

        this.cdr.detectChanges();
      });
    });
    this.subscriptions.push(subMessage);

    this.socketService.listenToNotifications('nouvelle_demande_conge').subscribe((data) => {
        // NgZone.run() force Angular à exécuter la mise à jour dans sa zone
        // (les callbacks Socket.IO s'exécutent hors zone par défaut)
        this.ngZone.run(() => {
          this.playNotificationSound();
          this.flashTitle('Nouvelle demande de congé !');
          const nouveauConge = {
            ...data,
            employe: {
              nomComplet: data.employeNom,
              id: data.employeId,
              matricule: data.matricule,
            },
            statut: 'En attente',
            dateDemande: new Date().toISOString(),
            type: data.type,
            dateDebut: data.dateDebut,
            dateFin: data.dateFin,
            raison: data.raison,
            documentId: data.documentId,
          };
          if (this.notification) {
            this.notification.show('Nouvelle demande Congé !', `L'employé ${data.employeNom} a envoyé une demande.`);
          }
           this.demandesCongesEnAttente++;

          // Force la détection de changements
          this.cdr.detectChanges();
        });
      });
      /////////////////////////////////////////////////////////////////////////////////

    this.socketService.listenToNotifications('nouvelle_demande_pause').subscribe((data) => {
          this.ngZone.run(() => {
            this.playNotificationSound();
          this.flashTitle('Nouvelle demande de pause !');
            if (this.notification) {
              this.notification.show(
                'Nouvelle demande de pause !',
                `${data.employeNom} demande une pause de ${data.duree} min — "${data.typePause}"`
              );
            }
            // ✅ Incrémenter le badge
            this.demandesPausesEnAttente++;
            this.cdr.detectChanges();
          });
        });


    /////////////// Nettoyage des pauses au pointage sortie — avec ngZone + recalcul badge ////////////////
      const subNettoyage = this.socketService.onNettoyagePauses().subscribe((data) => {
      this.ngZone.run(() => {                         
        const idSortie  = data.employeId;
        const journeeId = data.journeeId;
        console.log(`🧹 Nettoyage des pauses pour l'employé : ${idSortie}`);

        const appartientEmploye = (pause: any) =>
          (journeeId ? pause.journee?.id === journeeId : false) ||
          Number(pause.journee?.employe?.id) === Number(idSortie) ||
          pause.journee?.employe?.documentId === idSortie;

        this.pausesEnAttente = this.pausesEnAttente.filter(p => !appartientEmploye(p));
        this.toutesLesPauses = this.toutesLesPauses.filter(p => !appartientEmploye(p));

        // ✅ Recalculer le badge
        this.demandesPausesEnAttente = this.pausesEnAttente.length;

        this.cdr.detectChanges(); 
      });
    });
    this.subscriptions.push(subNettoyage);

    const updateStatut = (empId: number, statut: string) => {
      const emp = this._allEmployes.find(e => Number(e.id) === Number(empId));
      if (!emp) return;
      emp.statut = statut;
      this.employesActifs  = this._allEmployes.filter(e => e.statut === 'Actif').length;
      this.employesEnPause = this._allEmployes.filter(e => e.statut === 'En pause').length;
      this.employesInactifs= this._allEmployes.filter(e => e.statut === 'Inactif').length;
      this._mettreAJourCharts();
      this._chargerMarkersMap(); // ✅ rafraîchir la carte
      this.cdr.detectChanges();
    };

    this.subs.push(this.socketService.listenToNotifications('pause_rapide_debut').subscribe((d: any) => this.ngZone.run(() => updateStatut(d.employeId, 'En pause'))));
    this.subs.push(this.socketService.listenToNotifications('pause_approuvee').subscribe((d: any)    => this.ngZone.run(() => updateStatut(d.employeId, 'En pause'))));
    this.subs.push(this.socketService.listenToNotifications('pause_fin').subscribe((d: any)          => this.ngZone.run(() => updateStatut(d.employeId, 'Actif'))));
  }

  // ─── Google Maps — Markers ────────────────────────────────────────────────

  async _chargerMarkersMap() {
  this.mapLoading = true;
  this.cdr.detectChanges();
 
  // Regrouper par localisation
  const groupes: { [loc: string]: any[] } = {};
  this._allEmployes.forEach(emp => {
    const loc = emp.localisation?.trim();
    if (!loc) return;
    if (!groupes[loc]) groupes[loc] = [];
    groupes[loc].push(emp);
  });
 
  const markers: MapMarkerData[] = [];
 
  // Géocoder chaque localisation en parallèle (plus rapide)
  const locs    = Object.keys(groupes);
  const coordsArr = await Promise.all(locs.map(loc => this._geocoder(loc)));
 
  locs.forEach((loc, i) => {
    const coords = coordsArr[i];
    if (!coords) return;
 
    const emps     = groupes[loc];
    const actifs   = emps.filter(e => e.statut === 'Actif').length;
    const pauses   = emps.filter(e => e.statut === 'En pause').length;
    const inactifs = emps.filter(e => e.statut === 'Inactif').length;
    const couleur  = actifs > 0 ? '#22c55e' : pauses > 0 ? '#f59e0b' : '#94a3b8';
 
    markers.push({ position: coords, label: String(emps.length), title: loc, couleur, emps, actifs, pauses, inactifs });
  });
 
  this.mapMarkers = markers;
 
  // ✅ Ajuster la vue pour inclure tous les markers
  if (markers.length > 0) {
    const lats       = markers.map(m => m.position.lat);
    const lngs       = markers.map(m => m.position.lng);
    const latMin     = Math.min(...lats), latMax = Math.max(...lats);
    const lngMin     = Math.min(...lngs), lngMax = Math.max(...lngs);
    const dispersion = Math.max(latMax - latMin, lngMax - lngMin);
 
    this.mapCenter = { lat: (latMin + latMax) / 2, lng: (lngMin + lngMax) / 2 };
 
    // Zoom selon dispersion
    if      (dispersion > 40) this.mapZoom = 2;
    else if (dispersion > 20) this.mapZoom = 3;
    else if (dispersion > 10) this.mapZoom = 4;
    else if (dispersion > 5)  this.mapZoom = 5;
    else if (dispersion > 2)  this.mapZoom = 6;
    else if (dispersion > 0.5)this.mapZoom = 7;
    else                      this.mapZoom = 10;
  }
 
  this.mapLoading = false;
  this.cdr.detectChanges();
}

  // ✅ Ouvrir info window au clic sur un marker
  ouvrirInfoWindow(marker: MapMarkerData) {
    this.markerSelectionne  = marker;
    this.infoWindowPos      = marker.position;
    this.infoWindowOuverte  = true;
    this.cdr.detectChanges();
  }

  fermerInfoWindow() {
    this.infoWindowOuverte = false;
    this.markerSelectionne = null;
    this.cdr.detectChanges();
  }

  // ✅ Icône SVG colorée pour chaque marker
  getMarkerIcon(marker: MapMarkerData): google.maps.Icon {
    const couleur = encodeURIComponent(marker.couleur);
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="18" fill="${marker.couleur}" stroke="white" stroke-width="3"/>
        <text x="22" y="27" text-anchor="middle" fill="white" font-size="14" font-weight="700" font-family="Inter,sans-serif">${marker.emps.length}</text>
      </svg>
    `;
    return {
      url       : 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
      scaledSize: new google.maps.Size(44, 44),
      anchor    : new google.maps.Point(22, 22),
    };
  }

  rafraichirCarte() {
    this._chargerMarkersMap();
  }


private _geocoder(loc: string): Promise<google.maps.LatLngLiteral | null> {
  if (!loc?.trim()) return Promise.resolve(null);
 
  // Cache hit
  if (this._geoCache[loc]) return Promise.resolve(this._geoCache[loc]);
 
  return new Promise(resolve => {

    const geocoder = new google.maps.Geocoder();
 
    geocoder.geocode({ address: loc }, (results, status) => {
      if (status === google.maps.GeocoderStatus.OK && results && results.length > 0) {
        const loc_result = results[0].geometry.location;
        const coords: google.maps.LatLngLiteral = {
          lat: loc_result.lat(),
          lng: loc_result.lng()
        };
        this._geoCache[loc] = coords;
        console.log(`📍 "${loc}" → ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)} (${results[0].formatted_address})`);
        resolve(coords);
      } else {
        console.warn(`❌ Géocodage échoué pour "${loc}" — status: ${status}`);
        resolve(null);
      }
    });
  });
}

  // ─── Line Chart ───────────────────────────────────────────────────────────
  private _initHistoriqueHoraire() {
    if (this.totalEmployes === 0) {
      setTimeout(() => this._initHistoriqueHoraire(), 500);
      return;
    }
    this._construireHistoriqueDepuisStrapi();
  }

  private _construireHistoriqueDepuisStrapi() {
    const now    = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    const debut  = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const fin    = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const debutISO = new Date(debut.getTime() - offset).toISOString();
    const finISO   = new Date(fin.getTime()   - offset).toISOString();

    this.employeService.GetJourneesduJour(debutISO, finISO).subscribe({
      next: (journees: any[]) => {
        const hActuelle = now.getHours();
        const totalEmps = this.totalEmployes;
        this._historiqueHoraire = [];

        for (let h = 8; h <= Math.max(hActuelle, 9); h++) {
          const heureDebut = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, 0, 0);
          const heureFin   = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, 59, 59);
          let actifs = 0, pauses = 0;

          journees.forEach((j: any) => {
            const deb = new Date(j.dateDebut);
            const fi  = j.dateFin ? new Date(j.dateFin) : null;
            if (!(deb <= heureFin && (!fi || fi >= heureDebut))) return;
            const enPause = (j.pauses ?? []).some((p: any) => {
              if (p.statut !== 'Approuvé' && p.statut !== 'Terminé') return false;
              const pd = p.DateDebut ? new Date(p.DateDebut) : null;
              const pf = p.dateFin   ? new Date(p.dateFin)   : null;
              if (!pd) return false;
              return pd <= heureFin && (!pf || pf >= heureDebut);
            });
            if (enPause) pauses++; else actifs++;
          });

          this._historiqueHoraire.push({
            heure   : `${h}h`,
            actifs,
            pauses,
            inactifs: Math.max(0, totalEmps - actifs - pauses)
          });
        }

        this._sauvegarderHistorique();
        this._creerLineChart();
        this.cdr.detectChanges();
      },
      error: () => this._initHistoriqueFallback()
    });
  }

  private _initHistoriqueFallback() {
    const h = new Date().getHours();
    this._historiqueHoraire = [];
    for (let i = 8; i <= Math.max(h, 9); i++) {
      this._historiqueHoraire.push({
        heure   : `${i}h`,
        actifs  : i === h ? this.employesActifs   : 0,
        pauses  : i === h ? this.employesEnPause  : 0,
        inactifs: i === h ? this.employesInactifs : 0
      });
    }
    this._creerLineChart();
  }

  private _sauvegarderHistorique() {
    localStorage.setItem(`iowatch_historique_${new Date().toDateString()}`, JSON.stringify(this._historiqueHoraire));
  }

  private _creerLineChart() {
    const canvas = this.lineChartRef?.nativeElement;
    if (!canvas) return;
    this.lineChartInstance?.destroy();
    const { labels, actifs, pauses, inactifs } = this._getLineData();
    this.lineChartInstance = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label:'Actif',    data:actifs,   borderColor:'#22c55e', backgroundColor:'rgba(34,197,94,0.08)',  fill:true, tension:0.4, pointRadius:4, borderWidth:2 },
          { label:'En pause', data:pauses,   borderColor:'#f59e0b', backgroundColor:'rgba(245,158,11,0.06)', fill:true, tension:0.4, pointRadius:4, borderWidth:2 },
          { label:'Inactif',  data:inactifs, borderColor:'#94a3b8', backgroundColor:'rgba(148,163,184,0.05)',fill:true, tension:0.4, pointRadius:3, borderWidth:1.5 }
        ]
      },
      options: {
        responsive:true, maintainAspectRatio:false,
        interaction:{ intersect:false, mode:'index' }, animation:{ duration:500 },
        plugins:{
          legend:{ display:false },
          tooltip:{ backgroundColor:'#1e293b', titleColor:'#f8fafc', bodyColor:'#cbd5e1', padding:10, cornerRadius:8 }
        },
        scales:{
          x:{ grid:{ color:'rgba(0,0,0,0.04)' }, ticks:{ color:'#9ca3af', font:{ size:11 } } },
          y:{ beginAtZero:true, grid:{ color:'rgba(0,0,0,0.04)' }, ticks:{ color:'#9ca3af', font:{ size:11 }, stepSize:1 } }
        }
      }
    });
  }

  private _getLineData() {
    return {
      labels  : this._historiqueHoraire.map(h => h.heure),
      actifs  : this._historiqueHoraire.map(h => h.actifs),
      pauses  : this._historiqueHoraire.map(h => h.pauses),
      inactifs: this._historiqueHoraire.map(h => h.inactifs)
    };
  }

  // ─── Donut Chart ───────────────────────────────────────────────────────────

  private _creerDonutChart() {
    const canvas = this.donutChartRef?.nativeElement;
    if (!canvas) return;
    this.donutChartInstance?.destroy();
    this._calculerDonutDepts();
    this.donutChartInstance = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: this.donutLabels,
        datasets: [{ data:this.donutData, backgroundColor:this.donutColors.slice(0,this.donutLabels.length), borderWidth:2, borderColor:'#ffffff', hoverOffset:4 }]
      },
      options: {
        responsive:true, maintainAspectRatio:false, cutout:'72%', animation:{ duration:600 },
        plugins:{ legend:{ display:false }, tooltip:{ backgroundColor:'#1e293b', titleColor:'#f8fafc', bodyColor:'#cbd5e1', padding:10, cornerRadius:8 } }
      }
    });
  }

  private _calculerDonutDepts() {
    const map: { [d: string]: number } = {};
    this._allEmployes.filter(e => e.statut === 'Actif' || e.statut === 'En pause').forEach(e => {
      const d = e.departement ?? 'Autre';
      map[d] = (map[d] ?? 0) + 1;
    });
    this.donutLabels = Object.keys(map);
    this.donutData   = Object.values(map);
  }


  // ─── Mise à jour des charts ───────────────────────────────────────────────

  private _mettreAJourCharts() {
    if (this.lineChartInstance && this._historiqueHoraire.length) {
      const label = `${new Date().getHours()}h`;
      const last  = this._historiqueHoraire[this._historiqueHoraire.length - 1];
      if (last.heure === label) {
        last.actifs = this.employesActifs; last.pauses = this.employesEnPause; last.inactifs = this.employesInactifs;
      } else {
        this._historiqueHoraire.push({ heure:label, actifs:this.employesActifs, pauses:this.employesEnPause, inactifs:this.employesInactifs });
        if (this._historiqueHoraire.length > 12) this._historiqueHoraire.shift();
      }
      const { labels, actifs, pauses, inactifs } = this._getLineData();
      this.lineChartInstance.data.labels = labels;
      this.lineChartInstance.data.datasets[0].data = actifs;
      this.lineChartInstance.data.datasets[1].data = pauses;
      this.lineChartInstance.data.datasets[2].data = inactifs;
      this.lineChartInstance.update('none');
      this._sauvegarderHistorique();
    }
    if (this.donutChartInstance) {
      this._calculerDonutDepts();
      this.donutChartInstance.data.labels = this.donutLabels;
      this.donutChartInstance.data.datasets[0].data = this.donutData;
      this.donutChartInstance.data.datasets[0].backgroundColor = this.donutColors.slice(0,this.donutLabels.length) as any;
      this.donutChartInstance.update('none');
    }
    this.cdr.detectChanges();
  }


  
  private flashTitle(message: string) {
    const original = document.title;
    let toggle = false;
    if (this.titleInterval) clearInterval(this.titleInterval);
    this.titleInterval = setInterval(() => {
      document.title = toggle ? `🔔 ${message}` : original;
      toggle = !toggle;
    }, 1000);
    setTimeout(() => {
      clearInterval(this.titleInterval);
      document.title = original;
    }, 10000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        clearInterval(this.titleInterval);
        document.title = original;
      }
    }, { once: true });
  }

  // ─── Son de notification ──────────────────────────────────────────────────
  private playNotificationSound() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const tone = (freq: number, delay: number, vol: number, dur: number) => {
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'sine'; osc.frequency.value = freq;
        const t0 = ctx.currentTime + delay;
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.start(t0); osc.stop(t0 + dur);
      };
      tone(523, 0,    0.12, 0.4);
      tone(659, 0.05, 0.10, 0.35);
      tone(784, 0.10, 0.08, 0.3);
    } catch (e) {
      console.warn('Son non disponible', e);
    }
  }



}