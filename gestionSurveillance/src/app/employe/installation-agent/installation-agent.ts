import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { Chatbot } from '../../chatbot/chatbot';
import { SocketService } from '../../Services2/socket-service';

@Component({
  selector: 'app-installation-agent',
  imports: [CommonModule, Chatbot],
  templateUrl: './installation-agent.html',
  styleUrl: './installation-agent.css',
})
export class InstallationAgentComponent implements OnInit {
  employe: any = null;
  verificationEnCours = false;
  telechargementLance = false;
  installationDetectee = false;
  errorMessage = '';
  readonly guideSteps = [
    {
      icon: 'bi-download',
      title: "Telecharger l'installateur",
      text: "Cliquez sur \"Telecharger l'agent\" puis attendez la fin du telechargement du fichier .exe."
    },
    {
      icon: 'bi-play-circle',
      title: 'Lancer le setup',
      text: "Ouvrez `IOWatch-Agent-Setup.exe` depuis votre navigateur ou le dossier Telechargements."
    },
    {
      icon: 'bi-shield-check',
      title: 'Valider les autorisations',
      text: 'Acceptez les messages de securite si Windows vous demande une confirmation.'
    },
    {
      icon: 'bi-gear',
      title: 'Revenir verifier',
      text: "Une fois l'installation terminee, revenez sur cette page et cliquez sur \"J'ai deja installe l'agent\"."
    }
  ];
  readonly demoCards = [
    {
      title: "1. Ouvrir l'installateur",
      text: 'Reperez le fichier telecharge dans le navigateur ou dans le dossier Telechargements.',
      state: 'download',
      badge: 'Telechargement',
      action: 'Ouvrir le fichier',
      helper: 'Le nom attendu est IOWatch-Agent-Setup.exe'
    },
    {
      title: '2. Cliquer sur Installer',
      text: "Acceptez les etapes de l'assistant et laissez l'installation se terminer completement.",
      state: 'setup',
      badge: 'Assistant setup',
      action: 'Suivant puis Installer',
      helper: 'Conservez le chemin d installation par defaut'
    },
    {
      title: "3. Autoriser l'execution",
      text: 'Sur certains postes, Windows Defender ou le controle utilisateur peut demander une validation.',
      state: 'security',
      badge: 'Securite Windows',
      action: 'Autoriser',
      helper: 'Cliquez sur Oui ou Executer quand meme'
    },
    {
      title: '4. Verifier depuis la page',
      text: "Une fois l'installation finie, utilisez le bouton \"J'ai deja installe l'agent\" pour continuer.",
      state: 'verify',
      badge: 'Retour application',
      action: 'Verifier l installation',
      helper: "Attendez quelques secondes si l agent n est pas detecte immediatement"
    }
  ];

  private readonly agentDownloadUrl =
    'http://localhost:1337/uploads/IOWatch-Agent-Setup.exe';

  constructor(
    private router: Router,
    private socketService: SocketService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const userData = localStorage.getItem('user');
    this.employe = userData ? JSON.parse(userData) : null;

    if (!this.employe) {
      this.router.navigate(['/login']);
      return;
    }

    this.verifierInstallation(true);
  }

  telechargerAgent(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const link = document.createElement('a');
    link.href = this.agentDownloadUrl;
    link.download = 'IOWatch-Agent-Setup.exe';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    this.telechargementLance = true;
    this.errorMessage = '';
    localStorage.setItem('iowatch_agent_download_requested', 'true');
  }

  verifierInstallation(redirectionSilencieuse: boolean = false): void {
    this.verificationEnCours = true;
    this.errorMessage = '';

    this.socketService.pingLauncher().subscribe({
      next: () => {
        this.verificationEnCours = false;
        this.installationDetectee = true;
        localStorage.setItem('iowatch_agent_installe', 'true');
        localStorage.removeItem('iowatch_agent_download_requested');

        if (redirectionSilencieuse) {
          this.router.navigate(['/employe/dashboard']);
        }
      },
      error: () => {
        this.verificationEnCours = false;
        this.installationDetectee = false;
        localStorage.removeItem('iowatch_agent_installe');

        if (!redirectionSilencieuse) {
          this.errorMessage =
            "L'agent n'a pas encore ete detecte. Terminez l'installation puis cliquez a nouveau sur verifier.";
        }
      }
    });
  }

  ouvrirEspaceEmploye(): void {
    this.router.navigate(['/employe/dashboard']);
  }

  logout(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('jwt');
    this.router.navigate(['/login']);
  }
}
