import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, ElementRef, AfterViewChecked, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

export interface ChatMessage {
  from: 'bot' | 'user';
  text: string;
  time: string;
  buttons?: ChatButton[];
  isStepList?: boolean; // Pour un rendu spécifique des listes
}

export interface ChatButton {
  label: string;
  action: string;
  icon?: string; // Ajout d'icônes optionnelles
}

@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './chatbot.html',
  styleUrl: './chatbot.css',
})
export class Chatbot implements OnInit, AfterViewChecked {
  @Input() agentName: string = "Assistant d'Installation";
  @Input() agentStatus: string = "En ligne";
  @ViewChild('messagesContainer') messagesContainer!: ElementRef;

  isOpen: boolean = false;
  isMinimized: boolean = false;
  userInput: string = '';
  messages: ChatMessage[] = [];
  userCode: string = "EMP-4804"; 

  private shouldScroll = false;

  private flowMap: Record<string, { botText: string; buttons: ChatButton[] }> = {
    'WELCOME': {
      botText: '👋 Bonjour ! Je suis votre assistant d\'installation. Je vais vous guider pas à pas pour installer l\'agent de surveillance **IOWATCH** sur votre ordinateur.',
      buttons: [
        { label: '🚀 Commencer l\'installation', action: 'CHOOSE_OS' },
        { label: '❓ Pourquoi installer l\'agent ?', action: 'WHAT_IS_AGENT' },
        { label: '🔒 Vie privée & Performances', action: 'TECH_FAQ' },
      ]
    },

    // --- SECTION TECHNIQUE & QUESTIONS FRÉQUENTES ---
    'TECH_FAQ': {
      botText: 'Je comprends vos interrogations. Que souhaitez-vous savoir précisément ?',
      buttons: [
        { label: '🔋 Impact sur la batterie', action: 'BATTERY_INFO' },
        { label: '🌐 Consommation internet', action: 'DATA_USAGE' },
        { label: '🔒 Protection des données', action: 'PRIVACY' },
        { label: '🏠 Retour', action: 'WELCOME' },
      ]
    },
    'BATTERY_INFO': {
      botText: 'L\'agent **IOWATCH** est optimisé pour être extrêmement léger. Il utilise moins de 1% de vos ressources CPU. L\'impact sur votre batterie est quasi imperceptible.',
      buttons: [
        { label: '✅ C\'est noté', action: 'TECH_FAQ' },
        { label: '🚀 Installer', action: 'CHOOSE_OS' },
      ]
    },
    'DATA_USAGE': {
      botText: 'L\'agent n\'envoie pas de vidéos ou de fichiers lourds. Il transmet uniquement des métadonnées textuelles (taux de productivité) toutes les 15 minutes. Cela représente moins de 5 Mo par jour.',
      buttons: [
        { label: '✅ Parfait', action: 'TECH_FAQ' },
        { label: '🚀 Installer', action: 'CHOOSE_OS' },
      ]
    },

    // --- SECTION INSTALLATION PAR OS ---
    'CHOOSE_OS': {
      botText: 'Tout d\'abord, quel est votre système d\'exploitation ?',
      buttons: [
        { label: '🪟 Windows', action: 'DOWNLOAD_WIN' },
        { label: '🍎 macOS', action: 'DOWNLOAD_MAC' },
        { label: '🐧 Linux', action: 'DOWNLOAD_LINUX' },
      ]
    },
    'DOWNLOAD_WIN': {
      botText: '📩 Téléchargez l\'agent pour Windows ici. Une fois le fichier récupéré, cliquez sur "Étape suivante".',
      buttons: [
        { label: '📥 Télécharger (Windows)', action: 'INSTALL_STEPS' },
        { label: '➡️ Étape suivante', action: 'INSTALL_STEPS' },
      ]
    },
    'DOWNLOAD_MAC': {
      botText: '📩 Pour macOS, téléchargez le fichier .dmg. \n\n⚠️ **Note :** Vous devrez autoriser "Enregistrement de l\'écran" dans les préférences système.',
      buttons: [
        { label: '📥 Télécharger (.dmg)', action: 'INSTALL_STEPS' },
        { label: '➡️ Étape suivante', action: 'INSTALL_STEPS' },
      ]
    },
    'DOWNLOAD_LINUX': {
      botText: '📩 Pour Linux, nous fournissons un script d\'installation .sh ou un package .deb.',
      buttons: [
        { label: '📥 Télécharger (.sh)', action: 'INSTALL_STEPS' },
        { label: '➡️ Étape suivante', action: 'INSTALL_STEPS' },
      ]
    },

    // --- ÉTAPES D'INSTALLATION ET CONFIGURATION ---
    'INSTALL_STEPS': {
      botText: '✅ **Procédure d\'installation :**\n\n1️⃣ Exécutez le programme en tant qu\'administrateur\n2️⃣ Acceptez les conditions d\'utilisation\n3️⃣ L\'agent se logera dans votre barre des tâches (près de l\'horloge).\n\nAvez-vous réussi à lancer l\'application ?',
      buttons: [
        { label: '✅ Oui, l\'app est lancée', action: 'CONFIG_AGENT' },
        { label: '❌ Erreur d\'installation', action: 'MORE_QUESTIONS' },
      ]
    },
    'CONFIG_AGENT': {
      botText: `🎉 Presque fini ! \n\n1️⃣ Entrez votre code : **${this.userCode}**\n2️⃣ Cliquez sur **Activer**\n\nUne notification confirmera que votre session est désormais suivie.`,
      buttons: [
        { label: '✅ C\'est fait !', action: 'FINAL_CHECK' },
      ]
    },

    // --- ÉTATS FINAUX ---
    'FINAL_CHECK': {
      botText: '🔧 Vérification finale :\n\n• Icône présente en bas à droite ?\n• Statut affiché : "Connecté" ?\n\nSi tout est vert, vous êtes en règle !',
      buttons: [
        { label: '✅ Tout fonctionne !', action: 'SUCCESS' },
        { label: '⚠️ Toujours déconnecté', action: 'MORE_QUESTIONS' },
      ]
    },
    'SUCCESS': {
      botText: '🎊 Félicitations ! Votre poste est configuré avec **IOWATCH**. Travaillez bien !',
      buttons: [
        { label: '🏠 Retour au menu', action: 'WELCOME' },
      ]
    },
    'MORE_QUESTIONS': {
      botText: '📞 **Dépannage rapide :**\n\n• Vérifiez que votre antivirus ne bloque pas l\'agent.\n• Assurez-vous d\'être connecté à internet.\n• Redémarrez l\'agent en mode Administrateur.',
      buttons: [
        { label: '🔄 Réessayer', action: 'CHOOSE_OS' },
        { label: '📧 Contacter le support', action: 'CONTACT_SUPPORT' },
      ]
    }
};

  constructor(private sanitizer: DomSanitizer) {}

  formatText(text: string): SafeHtml {
    const formatted = text
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/✅/g, '<span style="color: #22c55e;">✅</span>')
      .replace(/\n/g, '<br>');
    return this.sanitizer.bypassSecurityTrustHtml(formatted);
  }

  ngOnInit(): void {
    // Initialisation avec le premier message
    this.triggerBotResponse('WELCOME');
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll) {
      this.scrollToBottom();
      this.shouldScroll = false;
    }
  }

  triggerBotResponse(action: string): void {
    const flow = this.flowMap[action];
    if (!flow) return;

    // Petit délai pour simuler une réflexion
    setTimeout(() => {
      this.messages.push({
        from: 'bot',
        text: flow.botText,
        time: this.getTime(),
        buttons: flow.buttons
      });
      this.shouldScroll = true;
    }, 500);
  }

  onButtonClick(button: ChatButton): void {
    this.messages.push({
      from: 'user',
      text: button.label,
      time: this.getTime()
    });
    this.shouldScroll = true;
    this.triggerBotResponse(button.action);
  }

  sendMessage(): void {
    if (!this.userInput.trim()) return;
    this.messages.push({ from: 'user', text: this.userInput, time: this.getTime() });
    const input = this.userInput.toLowerCase();
    this.userInput = '';
    this.shouldScroll = true;

    // Logique de mots-clés simple
    if (input.includes('install') || input.includes('comment')) {
      this.triggerBotResponse('CHOOSE_OS');
    } else {
      this.triggerBotResponse('MORE_QUESTIONS');
    }
  }

  private getTime(): string {
    return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  private scrollToBottom(): void {
    try {
      this.messagesContainer.nativeElement.scrollTop = this.messagesContainer.nativeElement.scrollHeight;
    } catch (err) {}
  }

  toggleChat() { this.isOpen = !this.isOpen; }


  /* --- Ajoutez ces méthodes dans la classe Chatbot --- */

// Gère la réduction de la fenêtre de chat
minimize(): void {
  this.isMinimized = true;
  this.isOpen = false;
}

// Gère la fermeture complète du chat
close(): void {
  this.isOpen = false;
  this.isMinimized = false;
}

onEnter(event: KeyboardEvent): void {
  if (event.key === 'Enter') {
    this.sendMessage();
  }
}

}