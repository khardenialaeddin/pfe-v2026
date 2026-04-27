import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  Component,
  Inject,
  PLATFORM_ID,
  ViewChild,
  ElementRef,
  AfterViewInit,
  OnInit,
  OnDestroy,
} from '@angular/core';
import { Router } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import { forkJoin, interval, of, Subscription } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { EmployeService } from '../../Services/employe';
import { Projects } from '../../Services/projects';
import { CongesService } from '../../Services/conges';
import { Pause } from '../../Services2/pause';
import { Alertes } from '../../Services2/alertes';
import { Settings } from '../../settings';

Chart.register(...registerables);

export interface EmployeLocalisation {
  id: number;
  nom: string;
  poste: string;
  statut: 'actif' | 'pause' | 'inactif';
  latitude: number;
  longitude: number;
  localisation?: string;
  localisationSource?: 'gps' | 'ville' | 'entreprise';
}

interface MeilleurEmploye {
  nomComplet: string;
  poste: string;
  departement: string;
  score: number;
  pauses: number;
  conges: number;
  alertes: number;
  statut: string;
}

@Component({
  selector: 'app-dashbord',
  imports: [CommonModule],
  templateUrl: './dashbord.html',
  styleUrl: './dashbord.css',
})
export class Dashbord implements AfterViewInit, OnInit, OnDestroy {
  @ViewChild('lineChart') lineChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('donutChart') donutChartRef!: ElementRef<HTMLCanvasElement>;

  user: any = {};
  sidebarCollapsed: boolean = this.getSidebarState();
  isReady = false;

  employes: EmployeLocalisation[] = [];
  lastMapUpdate = '--:--';
  isRefreshing = false;
  activiteJourSub = 'Statut des employés mis à jour en temps réel';
  projetsActifsCount = 0;
  projetsAjoutesSemaine = 0;
  employesCount = 0;
  employesEnCongeCount = 0;
  demandesEnAttenteCount = 0;
  pausesEnAttenteCount = 0;
  congesEnAttenteCount = 0;
  alertesActivesCount = 0;
  notificationsCount = 0;
  displayProjetsActifsCount = 0;
  displayEmployesCount = 0;
  displayDemandesEnAttenteCount = 0;
  displayAlertesActivesCount = 0;
  currentMonthLabel = '';
  currentDateTimeLabel = '';
  statusCounts = { actif: 0, pause: 0, inactif: 0 };
  settings: any;
  recentActivities: { icon: string; text: string; time: string }[] = [];
  recentAddedEmployes: any[] = [];
  topEmploye: MeilleurEmploye | null = null;

  private L: any;
  private map: any;
  private markers: Map<number, any> = new Map();
  private refreshSub!: Subscription;
  private clockSub?: Subscription;
  private lineChart?: Chart;
  private donutChart?: Chart;
  private activiteSnapshots: { label: string; actif: number; pause: number; inactif: number }[] = [];
  private kpiAnimationFrame?: number;
  private readonly defaultMapCenter: [number, number] = [36.806, 10.181];
  private readonly cityCoordinates: Record<string, [number, number]> = {
    tunis: [36.8065, 10.1815],
    ariana: [36.8663, 10.1647],
    benarous: [36.7531, 10.2189],
    'ben arous': [36.7531, 10.2189],
    manouba: [36.8101, 10.0956],
    nabeul: [36.4561, 10.7376],
    hammamet: [36.4000, 10.6167],
    sousse: [35.8256, 10.6084],
    monastir: [35.7770, 10.8262],
    mahdia: [35.5047, 11.0622],
    sfax: [34.7406, 10.7603],
    gabes: [33.8815, 10.0982],
    medenine: [33.3549, 10.5055],
    djerba: [33.8076, 10.8451],
    zarzis: [33.5037, 11.1122],
    kairouan: [35.6781, 10.0963],
    bizerte: [37.2744, 9.8739],
    beja: [36.7256, 9.1817],
    jendouba: [36.5011, 8.7802],
    kef: [36.1742, 8.7049],
    siliana: [36.0849, 9.3708],
    zaghouan: [36.4029, 10.1429],
    tozeur: [33.9197, 8.1335],
    kebili: [33.7044, 8.9690],
    gafsa: [34.4250, 8.7842],
    kasserine: [35.1676, 8.8365],
    'sidi bouzid': [35.0382, 9.4849],
    sidi_bouzid: [35.0382, 9.4849],
    tataouine: [32.9297, 10.4518],
  };

  private demoData: EmployeLocalisation[] = [
    { id: 1, nom: 'Alice Rousseau', poste: 'Développeuse Frontend', statut: 'actif', latitude: 36.8065, longitude: 10.1815 },
    { id: 2, nom: 'Marc Dupont', poste: 'Développeur Backend', statut: 'actif', latitude: 36.8120, longitude: 10.1750 },
    { id: 3, nom: 'Sara Ben Ali', poste: 'Responsable RH', statut: 'pause', latitude: 36.8000, longitude: 10.1900 },
    { id: 4, nom: 'Karim Mansour', poste: 'DevOps', statut: 'actif', latitude: 36.8200, longitude: 10.1680 },
    { id: 5, nom: 'Léa Fontaine', poste: 'Designer UI/UX', statut: 'actif', latitude: 36.7950, longitude: 10.1830 },
    { id: 6, nom: 'Omar Sfaxi', poste: 'Data Analyst', statut: 'inactif', latitude: 36.8080, longitude: 10.1600 },
    { id: 7, nom: 'Nina Trabelsi', poste: 'Comptable', statut: 'actif', latitude: 36.8150, longitude: 10.1950 },
    { id: 8, nom: 'Yosef Khalil', poste: 'Sécurité Réseau', statut: 'pause', latitude: 36.7900, longitude: 10.1700 },
  ];

  constructor(
    private router: Router,
    private employeService: EmployeService,
    private projectsService: Projects,
    private congesService: CongesService,
    private pauseService: Pause,
    private alertesService: Alertes,
    private settingsService: Settings,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const userData = localStorage.getItem('user');
      this.user = userData ? JSON.parse(userData) : null;
      if (!this.user) {
        this.router.navigate(['/login']);
      }
    }
  }

  ngOnInit(): void {
    this.isReady = true;
    this.updateDateTimeLabel();
    if (isPlatformBrowser(this.platformId)) {
      this.clockSub = interval(1000).subscribe(() => this.updateDateTimeLabel());
    }
    this.settingsService.getSettings().subscribe({
      next: (res: any) => {
        const data = Array.isArray(res?.data) ? res.data[0] : (res?.data ?? res);
        this.settings = data || this.settings;
      },
    });
    this.loadKpis();
  }

  ngAfterViewInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.initLineChart();
      this.initDonutChart();
      this.initMap();
    }
  }

  ngOnDestroy(): void {
    this.refreshSub?.unsubscribe();
    this.clockSub?.unsubscribe();
    if (this.kpiAnimationFrame) cancelAnimationFrame(this.kpiAnimationFrame);
    this.lineChart?.destroy();
    this.donutChart?.destroy();
    if (this.map) this.map.remove();
  }

  private initMap(): void {
    import('leaflet').then((L) => {
      this.L = L.default ?? L;
      this.fixLeafletIcons();

      this.map = this.L.map('dashboard-map', {
        center: this.defaultMapCenter,
        zoom: 12,
        zoomControl: false,
      });

      this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(this.map);

      this.L.control.zoom({ position: 'topright' }).addTo(this.map);

      this.loadEmployes();

      this.refreshSub = interval(30000)
        .pipe(switchMap(() => this.fetchEmployesForMap()))
        .subscribe({
          next: (data) => {
            this.employes = data;
            this.updateMarkers();
            this.pushActiviteSnapshot();
            this.updateLineChart();
            this.updateDonutChart();
            this.updateTime();
          },
        });
    });
  }

  private updateDateTimeLabel(): void {
    const now = new Date();
    this.currentMonthLabel = now.toLocaleDateString('fr-FR', {
      month: 'long',
      year: 'numeric',
    });
    this.currentDateTimeLabel = now.toLocaleString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private loadEmployes(): void {
    this.fetchEmployesForMap()
      .subscribe({
        next: (data) => {
          this.employes = data;
          this.plotMarkers();
          this.pushActiviteSnapshot();
          this.updateLineChart();
          this.updateDonutChart();
          this.updateTime();
        },
        error: () => {
          this.employes = [];
          this.updateMarkers();
          this.pushActiviteSnapshot();
          this.updateLineChart();
          this.updateDonutChart();
          this.updateTime();
        },
      });
  }

  private plotMarkers(): void {
    const positionedEmployes = this.spreadOverlappingMarkers(this.employes);
    positionedEmployes.forEach((emp) => this.addMarker(emp));
    this.fitMapToEmployes();
  }

  private addMarker(emp: EmployeLocalisation): void {
    const color = this.statusColor(emp.statut);
    const initials = this.initials(emp.nom);

    const icon = this.L.divIcon({
      className: '',
      html: `<div style="
        width:34px;height:34px;background:${color};
        border:3px solid white;border-radius:50%;
        box-shadow:0 3px 10px rgba(0,0,0,0.25);
        display:flex;align-items:center;justify-content:center;
        font-family:Inter,system-ui,sans-serif;
        font-size:12px;font-weight:600;color:white;cursor:pointer;
      ">${initials}</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      popupAnchor: [0, -20],
    });

    const statusLabel: Record<string, string> = { actif: 'Actif', pause: 'En pause', inactif: 'Inactif' };

    const popup = `
      <div style="font-family:Inter,system-ui,sans-serif;padding:8px;min-width:160px">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
          <div style="width:34px;height:34px;border-radius:50%;background:${color};
            display:flex;align-items:center;justify-content:center;
            font-size:12px;font-weight:600;color:white;flex-shrink:0">${initials}</div>
          <div>
            <div style="font-weight:600;font-size:13px;color:#1c1e2b">${emp.nom}</div>
            <div style="font-size:11px;color:#7f85a9">${emp.poste}</div>
            <div style="font-size:11px;color:#7f85a9">${emp.localisation ?? 'Localisation non renseignee'}</div>
            <div style="font-size:11px;color:#7f85a9">${this.getLocationSourceLabel(emp.localisationSource)}</div>
          </div>
        </div>
        <div style="display:inline-flex;align-items:center;gap:5px;
          padding:3px 10px;border-radius:20px;font-size:11px;font-weight:500;
          background:${color}22;color:${color}">
          <div style="width:7px;height:7px;border-radius:50%;background:${color}"></div>
          ${statusLabel[emp.statut]}
        </div>
      </div>`;

    const marker = this.L.marker([emp.latitude, emp.longitude], { icon })
      .addTo(this.map)
      .bindPopup(popup, { closeButton: false, maxWidth: 220 });

    this.markers.set(emp.id, marker);
  }

  private updateMarkers(): void {
    this.markers.forEach((m) => m.remove());
    this.markers.clear();
    this.plotMarkers();
  }

  refreshMap(): void {
    this.isRefreshing = true;
    this.fetchEmployesForMap()
      .subscribe({
        next: (data) => {
          this.employes = data;
          this.updateMarkers();
          this.pushActiviteSnapshot();
          this.updateLineChart();
          this.updateDonutChart();
          this.updateTime();
          setTimeout(() => (this.isRefreshing = false), 600);
        },
        error: () => {
          this.isRefreshing = false;
        },
      });
  }

  statusColor(statut: string): string {
    return ({ actif: '#2cc56e', pause: '#f5a623', inactif: '#9b9eb5' } as any)[statut] ?? '#ccc';
  }

  private fetchEmployesForMap() {
    return this.employeService.GetAll().pipe(
      map((res: any) => {
        const employes = Array.isArray(res?.data) ? res.data : [];
        return employes
          .map((emp: any) => this.toEmployeLocalisation(emp))
          .filter((emp: EmployeLocalisation | null): emp is EmployeLocalisation => emp !== null);
      }),
      catchError(() => of(this.demoData))
    );
  }

  private toEmployeLocalisation(emp: any): EmployeLocalisation | null {
    const latitude = this.toNumber(emp?.latitude);
    const longitude = this.toNumber(emp?.longitude);
    const villeCoordinates = this.resolveCoordinates(emp?.localisation);
    const coordinates =
      latitude != null && longitude != null
        ? ([latitude, longitude] as [number, number])
        : (villeCoordinates ?? this.defaultMapCenter);
    const localisationSource =
      latitude != null && longitude != null
        ? 'gps'
        : (villeCoordinates ? 'ville' : 'entreprise');

    return {
      id: Number(emp?.id),
      nom: emp?.nomComplet ?? 'Employe',
      poste: emp?.poste ?? 'Poste non renseigne',
      statut: this.normalizeStatut(emp?.statut),
      latitude: coordinates[0],
      longitude: coordinates[1],
      localisation: emp?.localisation ?? '',
      localisationSource,
    };
  }

  private toNumber(value: any): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private normalizeStatut(statut: string): 'actif' | 'pause' | 'inactif' {
    const value = (statut ?? '').toString().trim().toLowerCase();
    if (value === 'actif') return 'actif';
    if (value === 'en pause' || value === 'pause') return 'pause';
    return 'inactif';
  }

  private resolveCoordinates(localisation: string): [number, number] | null {
    const key = (localisation ?? '')
      .toString()
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (!key) return null;
    return this.cityCoordinates[key] ?? null;
  }

  private getLocationSourceLabel(source?: 'gps' | 'ville' | 'entreprise'): string {
    if (source === 'gps') return 'Position GPS';
    if (source === 'ville') return 'Position via ville';
    return 'Position siege entreprise';
  }

  private fitMapToEmployes(): void {
    if (!this.map || !this.L) return;
    if (this.employes.length === 0) {
      this.map.setView(this.defaultMapCenter, 6);
      return;
    }

    if (this.employes.length === 1) {
      const emp = this.employes[0];
      this.map.setView([emp.latitude, emp.longitude], 13);
      return;
    }

    const bounds = this.L.latLngBounds(this.employes.map((emp) => [emp.latitude, emp.longitude]));
    this.map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
  }

  private spreadOverlappingMarkers(employes: EmployeLocalisation[]): EmployeLocalisation[] {
    const groups = new Map<string, EmployeLocalisation[]>();

    employes.forEach((emp) => {
      const key = `${emp.latitude.toFixed(5)}:${emp.longitude.toFixed(5)}`;
      const current = groups.get(key) ?? [];
      current.push(emp);
      groups.set(key, current);
    });

    const result: EmployeLocalisation[] = [];

    groups.forEach((group) => {
      if (group.length === 1) {
        result.push(group[0]);
        return;
      }

      const radius = 0.00035;
      group.forEach((emp, index) => {
        const angle = (Math.PI * 2 * index) / group.length;
        result.push({
          ...emp,
          latitude: emp.latitude + Math.sin(angle) * radius,
          longitude: emp.longitude + Math.cos(angle) * radius,
        });
      });
    });

    return result;
  }

  private initials(nom: string): string {
    return nom.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase();
  }

  getinitials(nom: string): string {
    return (nom || '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  }

  getSidebarState(): boolean {
    if (isPlatformBrowser(this.platformId)) {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    }
    return false;
  }

  toggleSidebar(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem('sidebar_collapsed', String(this.sidebarCollapsed));
    }
  }

  private updateTime(): void {
    const now = new Date();
    this.lastMapUpdate = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  }

  private fixLeafletIcons(): void {
    delete (this.L.Icon.Default.prototype as any)._getIconUrl;
    this.L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'assets/marker-icon-2x.png',
      iconUrl: 'assets/marker-icon.png',
      shadowUrl: 'assets/marker-shadow.png',
    });
  }

  private initLineChart(): void {
    this.lineChart = new Chart(this.lineChartRef.nativeElement, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: 'Actif',
            data: [],
            borderColor: '#2cc56e',
            backgroundColor: 'rgba(44, 197, 110, 0.08)',
            borderWidth: 2,
            pointBackgroundColor: '#2cc56e',
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.4,
            fill: true,
          },
          {
            label: 'En pause',
            data: [],
            borderColor: '#f5a623',
            backgroundColor: 'rgba(245, 166, 35, 0.08)',
            borderWidth: 2,
            pointBackgroundColor: '#f5a623',
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.4,
            fill: true,
          },
          {
            label: 'Inactif',
            data: [],
            borderColor: '#bbb',
            backgroundColor: 'transparent',
            borderWidth: 1.5,
            pointBackgroundColor: '#bbb',
            pointRadius: 3,
            pointHoverRadius: 5,
            tension: 0,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { mode: 'index', intersect: false },
        },
        scales: {
          x: {
            ticks: { color: '#9b9eb5', font: { size: 11 } },
            grid: { color: 'rgba(0,0,0,0.05)' },
          },
          y: {
            min: 0,
            suggestedMax: 12,
            ticks: { color: '#9b9eb5', font: { size: 11 }, stepSize: 1 },
            grid: { color: 'rgba(0,0,0,0.05)' },
          },
        },
      },
    });
  }

  private initDonutChart(): void {
    this.donutChart = new Chart(this.donutChartRef.nativeElement, {
      type: 'doughnut',
      data: {
        labels: ['Actifs', 'En pause', 'Inactifs'],
        datasets: [
          {
            data: [0, 0, 0],
            backgroundColor: ['#2cc56e', '#f5a623', '#9b9eb5'],
            borderWidth: 0,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: {},
        },
      },
      plugins: [
        {
          id: 'centerText',
          beforeDraw: (chart) => {
            const { width, height, ctx } = chart;
            const total = this.employes.length;
            ctx.save();
            ctx.font = '500 28px system-ui';
            ctx.fillStyle = '#1c1e2b';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(total), width / 2, height / 2);
            ctx.restore();
          },
        },
      ],
    });
  }

  private pushActiviteSnapshot(): void {
    const counts = this.getStatusCounts();
    const label = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    const lastSnapshot = this.activiteSnapshots[this.activiteSnapshots.length - 1];
    const unchanged = !!lastSnapshot
      && lastSnapshot.actif === counts.actif
      && lastSnapshot.pause === counts.pause
      && lastSnapshot.inactif === counts.inactif;

    if (unchanged) {
      this.activiteSnapshots[this.activiteSnapshots.length - 1] = { label, ...counts };
    } else {
      this.activiteSnapshots.push({ label, ...counts });
    }

    if (this.activiteSnapshots.length > 8) {
      this.activiteSnapshots = this.activiteSnapshots.slice(-8);
    }

    this.activiteJourSub = `Statut de ${this.employes.length} employé(s) mis à jour à ${label}`;
  }

  private updateLineChart(): void {
    if (!this.lineChart) return;

    const counts = this.getStatusCounts();
    const snapshots = this.activiteSnapshots.length
      ? this.activiteSnapshots
      : [{ label: this.lastMapUpdate, ...counts }];

    this.lineChart.data.labels = snapshots.map((s) => s.label);
    this.lineChart.data.datasets[0].data = snapshots.map((s) => s.actif);
    this.lineChart.data.datasets[1].data = snapshots.map((s) => s.pause);
    this.lineChart.data.datasets[2].data = snapshots.map((s) => s.inactif);

    const maxValue = Math.max(1, ...snapshots.map((s) => Math.max(s.actif, s.pause, s.inactif)));
    const yScale = this.lineChart.options.scales?.['y'] as { suggestedMax?: number } | undefined;
    if (yScale) {
      yScale.suggestedMax = Math.max(3, maxValue + 1);
    }

    this.lineChart.update();
  }

  private updateDonutChart(): void {
    if (!this.donutChart) return;

    const counts = this.getStatusCounts();
    this.statusCounts = counts;
    this.donutChart.data.datasets[0].data = [counts.actif, counts.pause, counts.inactif];
    this.donutChart.update();
  }

  private getStatusCounts(): { actif: number; pause: number; inactif: number } {
    const counts = this.employes.reduce(
      (acc, emp) => {
        if (emp.statut === 'actif') acc.actif++;
        else if (emp.statut === 'pause') acc.pause++;
        else acc.inactif++;
        return acc;
      },
      { actif: 0, pause: 0, inactif: 0 }
    );
    this.statusCounts = counts;
    return counts;
  }

  private loadKpis(): void {
    forkJoin({
      projets: this.projectsService.GetAll(),
      employes: this.employeService.GetAll(),
      conges: this.congesService.getConges(),
      pauses: this.pauseService.getPauses(),
      alertes: this.alertesService.getAlertes(),
    }).subscribe({
      next: ({ projets, employes, conges, pauses, alertes }: any) => {
        const projetsData = projets?.data ?? [];
        const employesData = employes?.data ?? [];
        const congesData = conges?.data ?? [];
        const pausesData = pauses?.data ?? [];
        const alertesData = alertes ?? [];

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const weekStart = new Date(today);
        const day = weekStart.getDay();
        const diffToMonday = day === 0 ? 6 : day - 1;
        weekStart.setDate(weekStart.getDate() - diffToMonday);
        weekStart.setHours(0, 0, 0, 0);

        this.projetsActifsCount = projetsData.filter((p: any) => {
          if (!p?.datelimite) return true;
          const deadline = new Date(p.datelimite);
          deadline.setHours(0, 0, 0, 0);
          return deadline >= today;
        }).length;

        this.projetsAjoutesSemaine = projetsData.filter((p: any) => {
          const createdAt = p?.createdAt ? new Date(p.createdAt) : null;
          return !!createdAt && createdAt >= weekStart;
        }).length;

        this.employesCount = employesData.length;
        this.recentAddedEmployes = [...employesData]
          .sort((a: any, b: any) => new Date(b?.createdAt ?? 0).getTime() - new Date(a?.createdAt ?? 0).getTime())
          .slice(0, 6);
        this.employesEnCongeCount = congesData.filter((c: any) => {
          const statut = c?.statut?.trim();
          const debut = c?.dateDebut ? new Date(c.dateDebut) : null;
          const fin = c?.dateFin ? new Date(c.dateFin) : null;
          if (!debut || !fin || statut !== 'Approuvé') return false;
          debut.setHours(0, 0, 0, 0);
          fin.setHours(23, 59, 59, 999);
          return today >= debut && today <= fin;
        }).length;

        this.pausesEnAttenteCount = pausesData.filter((p: any) => p?.statut?.trim() === 'En attente').length;
        this.congesEnAttenteCount = congesData.filter((c: any) => c?.statut?.trim() === 'En attente').length;
        this.demandesEnAttenteCount = this.pausesEnAttenteCount + this.congesEnAttenteCount;

        this.alertesActivesCount = alertesData.filter((a: any) => a && a.Lu === false).length;
        this.notificationsCount = this.alertesActivesCount + this.demandesEnAttenteCount;
        this.recentActivities = this.buildRecentActivities(pausesData, congesData, alertesData);
        this.topEmploye = this.computeTopEmploye(employesData, pausesData, congesData, alertesData);
        this.animateKpis();
      },
      error: (err) => console.error('Erreur chargement KPI dashboard admin:', err),
    });
  }

  private animateKpis(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.displayProjetsActifsCount = this.projetsActifsCount;
      this.displayEmployesCount = this.employesCount;
      this.displayDemandesEnAttenteCount = this.demandesEnAttenteCount;
      this.displayAlertesActivesCount = this.alertesActivesCount;
      return;
    }

    if (this.kpiAnimationFrame) cancelAnimationFrame(this.kpiAnimationFrame);

    const startValues = {
      projets: this.displayProjetsActifsCount,
      employes: this.displayEmployesCount,
      demandes: this.displayDemandesEnAttenteCount,
      alertes: this.displayAlertesActivesCount,
    };

    const endValues = {
      projets: this.projetsActifsCount,
      employes: this.employesCount,
      demandes: this.demandesEnAttenteCount,
      alertes: this.alertesActivesCount,
    };

    const duration = 850;
    const startTime = performance.now();

    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = easeOutCubic(progress);

      this.displayProjetsActifsCount = Math.round(startValues.projets + (endValues.projets - startValues.projets) * eased);
      this.displayEmployesCount = Math.round(startValues.employes + (endValues.employes - startValues.employes) * eased);
      this.displayDemandesEnAttenteCount = Math.round(startValues.demandes + (endValues.demandes - startValues.demandes) * eased);
      this.displayAlertesActivesCount = Math.round(startValues.alertes + (endValues.alertes - startValues.alertes) * eased);

      if (progress < 1) {
        this.kpiAnimationFrame = requestAnimationFrame(tick);
      }
    };

    this.kpiAnimationFrame = requestAnimationFrame(tick);
  }

  getEmployeInitials(name: string): string {
    return `${name ?? ''}`
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'EM';
  }

  formatEmployeAddedDate(dateStr?: string): string {
    if (!dateStr) return '--';
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  getEmployeDepartmentLabel(emp: any): string {
    return emp?.departement || 'Equipe';
  }

  getEmployeBadge(emp: any): string {
    const name = `${emp?.nomComplet ?? ''}`.trim().toLowerCase();
    const badges = ['01', '02', '03', '04'];
    const index = this.recentAddedEmployes.findIndex((item: any) => `${item?.nomComplet ?? ''}`.trim().toLowerCase() === name);
    return badges[index] ?? '05';
  }

  getActivityOrbitStyle(index: number, total: number): Record<string, string> {
    const count = Math.max(total, 1);
    const angle = (360 / count) * index - 90;
    return {
      '--orbit-angle': `${angle}deg`,
      '--orbit-delay': `${index * -1.9}s`,
    };
  }

  private computeTopEmploye(employes: any[], pauses: any[], conges: any[], alertes: any[]): MeilleurEmploye | null {
    if (!Array.isArray(employes) || employes.length === 0) return null;

    const scored = employes.map((emp: any) => {
      const employeId = Number(emp?.id);
      const pauseCount = pauses.filter((p: any) => Number(p?.journee?.employe?.id) === employeId).length;
      const congeCount = conges.filter((c: any) => Number(c?.employe?.id) === employeId).length;
      const alertCount = alertes.filter((a: any) => Number(a?.journee?.employe?.id) === employeId).length;
      const statut = `${emp?.statut ?? ''}`.trim().toLowerCase();

      let score = 72;
      if (statut === 'actif') score += 18;
      else if (statut === 'en pause' || statut === 'pause') score += 8;
      else score -= 6;

      score -= pauseCount * 4;
      score -= congeCount * 5;
      score -= alertCount * 6;

      score = Math.max(35, Math.min(98, score));

      return {
        nomComplet: emp?.nomComplet ?? 'Employe',
        poste: emp?.poste ?? 'Poste non renseigne',
        departement: emp?.departement ?? 'Equipe',
        score,
        pauses: pauseCount,
        conges: congeCount,
        alertes: alertCount,
        statut: emp?.statut ?? 'Inactif',
      } as MeilleurEmploye;
    });

    scored.sort((a, b) => b.score - a.score || a.pauses - b.pauses || a.conges - b.conges || a.alertes - b.alertes);
    return scored[0] ?? null;
  }

  private buildRecentActivities(pausesData: any[], congesData: any[], alertesData: any[]): { icon: string; text: string; time: string }[] {
    const pauseItems = pausesData.map((p: any) => ({
      icon: 'bi-person-up',
      text: `Demande de pause · ${p?.journee?.employe?.nomComplet ?? 'Employé inconnu'}`,
      date: p?.createdAt ? new Date(p.createdAt) : null,
    }));

    const congeItems = congesData.map((c: any) => ({
      icon: 'bi-calendar-check',
      text: `Demande de congé · ${c?.employe?.nomComplet ?? 'Employé inconnu'}`,
      date: c?.createdAt ? new Date(c.createdAt) : null,
    }));

    const alerteItems = alertesData.map((a: any) => ({
      icon: 'bi-shield-exclamation',
      text: `${a?.type ? this.formatAlerteType(a.type) : 'Alerte surveillance'} · ${a?.journee?.employe?.nomComplet ?? 'Employé inconnu'}`,
      date: a?.createdAt ? new Date(a.createdAt) : null,
    }));

    return [...pauseItems, ...congeItems, ...alerteItems]
      .filter((item) => item.date)
      .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0))
      .slice(0, 5)
      .map((item) => ({
        icon: item.icon,
        text: item.text,
        time: this.getRelativeTime(item.date as Date),
      }));
  }

  private formatAlerteType(type: string): string {
    if (type === 'inactivite_souris') return 'Inactivité détectée';
    if (type === 'alerte_similarite') return 'Alerte similarité';
    return 'Alerte surveillance';
  }

  private getRelativeTime(date: Date): string {
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.max(1, Math.floor(diffMs / 60000));
    if (diffMin < 60) return `il y a ${diffMin} min`;

    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `il y a ${diffHours} h`;

    const diffDays = Math.floor(diffHours / 24);
    return `il y a ${diffDays} j`;
  }

  ToEmployee() { this.router.navigate(['/admin/employes']); }
  ToSurveillance() { this.router.navigate(['/admin/surveillance']); }
  ToConges() { this.router.navigate(['/admin/conges']); }
  toPauses() { this.router.navigate(['/admin/pauses']); }
  toProjets() { this.router.navigate(['/admin/projets']); }
  toNotifications() { this.router.navigate(['/admin/notifications']); }
  toSettings() { this.router.navigate(['/admin/settings']); }

  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user');
      localStorage.removeItem('jwt');
      localStorage.removeItem('admin_theme');
      this.router.navigate(['/login']);
    }
  }
}
