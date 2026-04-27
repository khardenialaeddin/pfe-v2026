import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, ElementRef, AfterViewChecked, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

export interface ChatMessage {
  from: 'bot' | 'user';
  text: string;
  time: string;
  buttons?: ChatButton[];
}

export interface ChatButton {
  label: string;
  action: string;
  style?: 'primary' | 'secondary' | 'danger' | 'success';
}

@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './chatbot.html',
  styleUrl: './chatbot.css',
})
export class Chatbot implements OnInit, AfterViewChecked {
  @Input() agentName: string = "Assistant IOWATCH";
  @Input() agentStatus: string = "En ligne";
  @Input() mode: 'default' | 'installation' = 'default';
  @ViewChild('messagesContainer') messagesContainer!: ElementRef;

  isOpen       = false;
  isMinimized  = false;
  isTyping     = false;
  userInput    = '';
  messages: ChatMessage[] = [];
  userCode     = 'EMP-4804';
  unreadCount  = 0;

  private shouldScroll = false;

  private flowMap: Record<string, { botText: string; buttons: ChatButton[] }> = {

    'INSTALL_WELCOME': {
      botText: `Bonjour. Je suis l'assistant d'installation **IOWATCH**.\n\nJe vous aide uniquement a installer et activer l'agent sur ce poste.\n\nChoisissez l'etape sur laquelle vous avez besoin d'aide.`,
      buttons: [
        { label: "Telecharger l'agent", action: 'DOWNLOAD_WIN', style: 'primary' },
        { label: "Etapes d'installation", action: 'INSTALL_STEPS_WIN', style: 'secondary' },
        { label: 'Autorisations Windows', action: 'WIN_ANTIVIRUS', style: 'secondary' },
        { label: "Verifier l'installation", action: 'FINAL_CHECK', style: 'secondary' },
      ]
    },

    'INSTALL_HELP': {
      botText: `Je suis disponible sur cette page uniquement pour l'installation de l'agent.\n\nJe peux vous guider pour le telechargement, l'execution du setup, les autorisations Windows et la verification finale.`,
      buttons: [
        { label: "Telecharger l'agent", action: 'DOWNLOAD_WIN', style: 'primary' },
        { label: "Voir les etapes", action: 'INSTALL_STEPS_WIN', style: 'secondary' },
        { label: 'Contacter le support', action: 'SUPPORT', style: 'secondary' },
      ]
    },

    'WELCOME': {
      botText: `Bonjour 👋 Je suis l'assistant **IOWATCH**.\n\nJe peux vous aider avec l'installation de l'agent, vos pointages, congés, pauses et rapports.\n\nQue puis-je faire pour vous ?`,
      buttons: [
        { label: '🖥️ Installer l\'agent',      action: 'CHOOSE_OS',     style: 'primary'   },
        { label: '🕐 Pointages & présence',     action: 'POINTAGE_MENU', style: 'secondary' },
        { label: '🏖️ Congés & absences',        action: 'CONGE_MENU',    style: 'secondary' },
        { label: '☕ Pauses',                   action: 'PAUSE_MENU',    style: 'secondary' },
        { label: '📊 Rapports de travail',      action: 'RAPPORT_MENU',  style: 'secondary' },
        { label: '❓ Autres questions',         action: 'FAQ_MENU',      style: 'secondary' },
      ]
    },

    'CHOOSE_OS': {
      botText: 'Sur quel système d\'exploitation travaillez-vous ?',
      buttons: [
        { label: '🪟 Windows', action: 'DOWNLOAD_WIN',   style: 'primary'   },
        { label: '🍎 macOS',   action: 'DOWNLOAD_MAC',   style: 'primary'   },
        { label: '🐧 Linux',   action: 'DOWNLOAD_LINUX', style: 'primary'   },
        { label: '🏠 Retour',  action: 'WELCOME',        style: 'secondary' },
      ]
    },

    'DOWNLOAD_WIN': {
      botText: '📥 **Téléchargement Windows**\n\nCliquez pour télécharger l\'installateur `.exe`.\n\n⚠️ Lancez-le en tant qu\'**administrateur** (clic droit → Exécuter en tant qu\'admin).',
      buttons: [
        { label: '📥 Télécharger IOWATCH.exe',  action: 'INSTALL_STEPS_WIN', style: 'primary'   },
        { label: '⬅️ Changer d\'OS',            action: 'CHOOSE_OS',         style: 'secondary' },
      ]
    },

    'DOWNLOAD_MAC': {
      botText: '📥 **Téléchargement macOS**\n\nTéléchargez le `.dmg` et glissez-le dans Applications.\n\n⚠️ Autorisez **Enregistrement de l\'écran** dans :\nPréférences Système → Confidentialité & Sécurité',
      buttons: [
        { label: '📥 Télécharger IOWATCH.dmg',  action: 'INSTALL_STEPS_MAC', style: 'primary'   },
        { label: '⬅️ Changer d\'OS',            action: 'CHOOSE_OS',         style: 'secondary' },
      ]
    },

    'DOWNLOAD_LINUX': {
      botText: '📥 **Téléchargement Linux**\n\n• **Debian/Ubuntu** : package `.deb`\n• **Autres** : script `.sh`\n\nExécutez : `sudo bash iowatch.sh`',
      buttons: [
        { label: '📥 Télécharger .deb',   action: 'INSTALL_STEPS_LINUX', style: 'primary'   },
        { label: '📥 Télécharger .sh',    action: 'INSTALL_STEPS_LINUX', style: 'primary'   },
        { label: '⬅️ Changer d\'OS',      action: 'CHOOSE_OS',           style: 'secondary' },
      ]
    },

    'INSTALL_STEPS_WIN': {
      botText: '✅ **Étapes Windows :**\n\n1️⃣ Lancez `IOWATCH.exe` en **administrateur**\n2️⃣ Acceptez les conditions\n3️⃣ Choisissez le dossier d\'installation\n4️⃣ Cliquez **Installer**\n5️⃣ L\'icône IOWATCH apparaît dans la barre des tâches\n\nL\'installation a-t-elle réussi ?',
      buttons: [
        { label: '✅ Oui, installé !',            action: 'CONFIG_AGENT',  style: 'success'   },
        { label: '❌ Antivirus bloque',           action: 'WIN_ANTIVIRUS', style: 'danger'    },
        { label: '❌ Autre problème',             action: 'SUPPORT',       style: 'secondary' },
      ]
    },

    'INSTALL_STEPS_MAC': {
      botText: '✅ **Étapes macOS :**\n\n1️⃣ Ouvrez `IOWATCH.dmg`\n2️⃣ Glissez dans **Applications**\n3️⃣ Ouvrir quand même (Préférences → Sécurité)\n4️⃣ Autorisez Enregistrement écran + Accessibilité\n5️⃣ L\'icône apparaît dans la barre de menu\n\nL\'installation a-t-elle réussi ?',
      buttons: [
        { label: '✅ Oui, installé !',           action: 'CONFIG_AGENT',   style: 'success'   },
        { label: '❌ macOS bloque l\'app',       action: 'MAC_GATEKEEPER', style: 'danger'    },
        { label: '❌ Autre problème',            action: 'SUPPORT',        style: 'secondary' },
      ]
    },

    'INSTALL_STEPS_LINUX': {
      botText: '✅ **Étapes Linux :**\n\n1️⃣ Terminal : `sudo dpkg -i iowatch.deb`\n   ou : `sudo bash iowatch.sh`\n2️⃣ Redémarrez votre session\n3️⃣ Lancez `iowatch-agent`\n\nL\'installation a-t-elle réussi ?',
      buttons: [
        { label: '✅ Oui, installé !',  action: 'CONFIG_AGENT', style: 'success'   },
        { label: '❌ Erreur droits',    action: 'LINUX_PERMS',  style: 'danger'    },
        { label: '❌ Autre problème',   action: 'SUPPORT',      style: 'secondary' },
      ]
    },

    'CONFIG_AGENT': {
      botText: `🎯 **Configuration de l'agent**\n\nEntrez votre code employé :\n\n**🔑 Votre code : ${this['userCode'] || 'EMP-XXXX'}**\n\nPuis cliquez **Activer**. Une notification confirmera que votre session est suivie.`,
      buttons: [
        { label: '✅ Agent actif !',              action: 'FINAL_CHECK', style: 'success'   },
        { label: '❓ Je ne trouve pas le champ', action: 'FIND_CODE',   style: 'secondary' },
      ]
    },

    'FIND_CODE': {
      botText: 'Pour trouver le champ code :\n\n1️⃣ Clic sur l\'icône IOWATCH (barre des tâches)\n2️⃣ Sélectionnez **"Configurer"**\n3️⃣ Le champ **"Code employé"** est en haut\n4️⃣ Saisissez et validez',
      buttons: [
        { label: '✅ Trouvé !',             action: 'FINAL_CHECK', style: 'success'   },
        { label: '📧 Contacter le support', action: 'SUPPORT',     style: 'secondary' },
      ]
    },

    'FINAL_CHECK': {
      botText: '🔍 **Vérification finale**\n\n• ✅ Icône IOWATCH visible ?\n• ✅ Statut : **"Connecté"** ?\n• ✅ Votre nom affiché ?\n\nSi tout est vert, vous êtes prêt !',
      buttons: [
        { label: '🎉 Tout fonctionne !',         action: 'SUCCESS',      style: 'success'   },
        { label: '⚠️ Statut "Déconnecté"',       action: 'DISCONNECTED', style: 'danger'    },
        { label: '⚠️ Nom incorrect',             action: 'WRONG_NAME',   style: 'secondary' },
      ]
    },

    'SUCCESS': {
      botText: '🎊 **Félicitations !**\n\nVotre poste est configuré avec **IOWATCH**. L\'agent suit automatiquement votre activité.\n\nN\'oubliez pas de **pointer votre arrivée** chaque matin. Bonne journée !',
      buttons: [
        { label: '🕐 Comment pointer ?', action: 'POINTAGE_ARRIVEE', style: 'primary'   },
        { label: '🏠 Menu principal',    action: 'WELCOME',          style: 'secondary' },
      ]
    },

    'WIN_ANTIVIRUS': {
      botText: '🛡️ **Antivirus bloque l\'installation**\n\n1️⃣ Ouvrez votre antivirus\n2️⃣ Ajoutez une **exclusion** pour `IOWATCH.exe`\n3️⃣ Relancez l\'installation\n\nOu désactivez la protection en temps réel pendant l\'installation.',
      buttons: [
        { label: '✅ Résolu !',          action: 'INSTALL_STEPS_WIN', style: 'success'   },
        { label: '❌ Toujours bloqué',   action: 'SUPPORT',           style: 'danger'    },
      ]
    },

    'MAC_GATEKEEPER': {
      botText: '🔒 **macOS bloque l\'application**\n\n1️⃣ Préférences Système → Confidentialité & Sécurité\n2️⃣ Cliquez **"Ouvrir quand même"** pour IOWATCH\n3️⃣ Confirmez avec votre mot de passe\n\nAlternative : **Ctrl + clic** sur l\'app → Ouvrir',
      buttons: [
        { label: '✅ Résolu !',      action: 'INSTALL_STEPS_MAC', style: 'success' },
        { label: '❌ Pas d\'option', action: 'SUPPORT',           style: 'danger'  },
      ]
    },

    'LINUX_PERMS': {
      botText: '🔧 **Erreur de droits Linux**\n\n```\nsudo chmod +x iowatch.sh\nsudo ./iowatch.sh\n```\n\nSi l\'erreur persiste, contactez le support avec le message exact.',
      buttons: [
        { label: '✅ Résolu !',          action: 'CONFIG_AGENT', style: 'success' },
        { label: '📧 Contacter support', action: 'SUPPORT',      style: 'danger'  },
      ]
    },

    'DISCONNECTED': {
      botText: '🔌 **Statut "Déconnecté"**\n\n• Vérifiez votre connexion internet\n• Pare-feu bloque peut-être le port 8080\n• Redémarrez l\'agent\n• Vérifiez que l\'heure système est exacte',
      buttons: [
        { label: '✅ Reconnecté !',      action: 'FINAL_CHECK', style: 'success' },
        { label: '📧 Contacter support', action: 'SUPPORT',     style: 'danger'  },
      ]
    },

    'WRONG_NAME': {
      botText: '👤 **Mauvais nom affiché**\n\nClic sur l\'icône IOWATCH → Paramètres → Ressaisir votre **code employé**.\n\nSi le problème persiste, contactez votre admin.',
      buttons: [
        { label: '✅ Corrigé !',         action: 'FINAL_CHECK', style: 'success'   },
        { label: '📧 Contacter support', action: 'SUPPORT',     style: 'secondary' },
      ]
    },

    'POINTAGE_MENU': {
      botText: '🕐 **Gestion des pointages**\n\nQue souhaitez-vous savoir ?',
      buttons: [
        { label: '▶️ Pointer l\'arrivée ?',    action: 'POINTAGE_ARRIVEE', style: 'primary'   },
        { label: '⏹️ Pointer la sortie ?',     action: 'POINTAGE_SORTIE',  style: 'primary'   },
        { label: '⏰ J\'ai oublié de pointer', action: 'OUBLI_POINTAGE',   style: 'secondary' },
        { label: '🔴 Marqué en retard',        action: 'RETARD_INFO',      style: 'secondary' },
        { label: '🏠 Menu principal',          action: 'WELCOME',          style: 'secondary' },
      ]
    },

    'POINTAGE_ARRIVEE': {
      botText: '▶️ **Pointer votre arrivée**\n\nDepuis votre **tableau de bord** :\n\n1️⃣ Cliquez sur **"Pointer arrivée"**\n2️⃣ Un toast de confirmation apparaît\n3️⃣ Le timer démarre automatiquement\n\n⚠️ Désactivé le weekend et pendant les congés.',
      buttons: [
        { label: '✅ Compris !',              action: 'POINTAGE_MENU',  style: 'success'   },
        { label: '❓ Le bouton est grisé',    action: 'BOUTON_GRISE',   style: 'secondary' },
        { label: '⏹️ Et pour la sortie ?',    action: 'POINTAGE_SORTIE', style: 'primary'  },
      ]
    },

    'POINTAGE_SORTIE': {
      botText: '⏹️ **Pointer votre sortie**\n\n1️⃣ Cliquez sur **"Pointer sortie"**\n2️⃣ Le formulaire de **rapport journalier** s\'ouvre\n3️⃣ Remplissez projet, description, heures\n4️⃣ Cliquez **"Soumettre et pointer sortie"**\n\n⚠️ Sans rapport complet, la sortie ne peut pas être enregistrée.',
      buttons: [
        { label: '✅ Compris !',                       action: 'POINTAGE_MENU', style: 'success'   },
        { label: '❓ Aucun projet disponible',         action: 'PAS_PROJET',    style: 'secondary' },
        { label: '🏠 Menu principal',                  action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'OUBLI_POINTAGE': {
      botText: '⚠️ **Oubli de pointage**\n\n• **Oubli arrivée :** Pointez dès que possible — retard si après 9h15\n• **Oubli sortie :** Clôture automatique à **18h00**\n• **Régularisation :** Contactez votre administrateur',
      buttons: [
        { label: '📧 Contacter l\'admin', action: 'CONTACT_ADMIN', style: 'primary'   },
        { label: '🏠 Menu principal',     action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'RETARD_INFO': {
      botText: '🔴 **Pointage en retard**\n\nUn retard est enregistré si vous pointez **après 9h15**.\n\nCela affecte votre **taux de ponctualité**. Si le retard est injustifié, contactez votre administrateur.',
      buttons: [
        { label: '📧 Signaler à l\'admin', action: 'CONTACT_ADMIN', style: 'primary'   },
        { label: '🏠 Menu principal',      action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'BOUTON_GRISE': {
      botText: '🔒 **Bouton de pointage grisé**\n\nCauses possibles :\n\n• **Weekend** : désactivé samedi/dimanche\n• **Congé approuvé** : vous êtes en congé\n• **Session active** : vous avez déjà pointé',
      buttons: [
        { label: '✅ Compris !',       action: 'POINTAGE_MENU', style: 'success'   },
        { label: '📧 Contacter admin', action: 'CONTACT_ADMIN', style: 'secondary' },
      ]
    },

    'PAS_PROJET': {
      botText: '📁 **Aucun projet disponible**\n\n• Aucun projet ne vous a été affecté\n• Vos projets ont une deadline dépassée\n\nContactez votre administrateur pour être affecté à un projet.',
      buttons: [
        { label: '📧 Contacter l\'admin', action: 'CONTACT_ADMIN', style: 'primary'   },
        { label: '🏠 Menu principal',     action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'PAUSE_MENU': {
      botText: '☕ **Gestion des pauses**\n\nQue souhaitez-vous savoir ?',
      buttons: [
        { label: '☕ Comment demander une pause ?', action: 'COMMENT_PAUSE', style: 'primary'   },
        { label: '⏱️ Durées autorisées',            action: 'DUREE_PAUSE',   style: 'secondary' },
        { label: '📊 Mon solde de pauses',          action: 'SOLDE_PAUSE',   style: 'secondary' },
        { label: '⏰ Retard de retour de pause',    action: 'RETARD_PAUSE',  style: 'secondary' },
        { label: '🏠 Menu principal',               action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'COMMENT_PAUSE': {
      botText: '☕ **Demander une pause**\n\n1️⃣ Cliquez sur **"Pause"** depuis votre tableau de bord\n2️⃣ Choisissez la **raison**\n3️⃣ Sélectionnez la **durée**\n4️⃣ Cliquez **"Démarrer la pause"**\n\n⚠️ "Autre raison" nécessite l\'approbation admin.',
      buttons: [
        { label: '✅ Compris !',                    action: 'PAUSE_MENU',    style: 'success'   },
        { label: '❓ Ma demande est en attente',    action: 'PAUSE_ATTENTE', style: 'secondary' },
        { label: '⏱️ Durées disponibles ?',         action: 'DUREE_PAUSE',   style: 'secondary' },
      ]
    },

    'DUREE_PAUSE': {
      botText: '⏱️ **Durées autorisées**\n\n• **Pauses rapides** (café, toilettes, prière, cigarette) : 5-30 min — **2/jour**\n• **Déjeuner** : 30 min à 1h — **1/jour**\n• **Autre raison** : 5 min à 3h — approbation requise\n\n⚠️ Retour tardif = absence non justifiée.',
      buttons: [
        { label: '✅ Compris !',      action: 'PAUSE_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',    style: 'secondary' },
      ]
    },

    'SOLDE_PAUSE': {
      botText: '📊 **Solde de pauses**\n\nChaque jour :\n• **2 pauses rapides**\n• **1 pause déjeuner**\n\nVisible dans la fenêtre de demande. Se **renouvelle chaque jour** au premier pointage.',
      buttons: [
        { label: '✅ Compris !',      action: 'PAUSE_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',    style: 'secondary' },
      ]
    },

    'RETARD_PAUSE': {
      botText: '⏰ **Retard de retour**\n\n• Timer passe à **00:00** et clignote rouge\n• Bouton devient **"Terminer (en retard)"**\n• Cliquez pour terminer — retard enregistré\n\nRevenez dès l\'expiration du timer.',
      buttons: [
        { label: '✅ Compris !',      action: 'PAUSE_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',    style: 'secondary' },
      ]
    },

    'PAUSE_ATTENTE': {
      botText: '⏳ **Demande en attente**\n\nVotre demande "Autre raison" est en cours d\'examen. Vous verrez le badge **"En attente d\'approbation"** sur votre tableau de bord.\n\nDès approbation, le timer démarre automatiquement.',
      buttons: [
        { label: '✅ D\'accord !',      action: 'PAUSE_MENU',    style: 'success'   },
        { label: '📧 Contacter admin',  action: 'CONTACT_ADMIN', style: 'secondary' },
      ]
    },

    'CONGE_MENU': {
      botText: '🏖️ **Gestion des congés**\n\nQue souhaitez-vous savoir ?',
      buttons: [
        { label: '📝 Faire une demande',      action: 'DEMANDE_CONGE', style: 'primary'   },
        { label: '📊 Mon solde de congés',    action: 'SOLDE_CONGE',   style: 'secondary' },
        { label: '🔄 Statut de ma demande',   action: 'STATUT_CONGE',  style: 'secondary' },
        { label: '❌ Demande refusée',        action: 'CONGE_REFUSE',  style: 'secondary' },
        { label: '🤒 Congé maladie',          action: 'CONGE_MALADIE', style: 'secondary' },
        { label: '🏠 Menu principal',         action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'DEMANDE_CONGE': {
      botText: '📝 **Faire une demande de congé**\n\n1️⃣ Menu → **"Demandes de congés"**\n2️⃣ Cliquez **"Nouvelle demande"**\n3️⃣ Remplissez : type, dates, raison\n4️⃣ Joignez un justificatif si nécessaire\n5️⃣ Soumettez — l\'admin est notifié immédiatement',
      buttons: [
        { label: '✅ Demande envoyée !',     action: 'STATUT_CONGE',  style: 'success'   },
        { label: '❓ Types de congés ?',     action: 'TYPES_CONGE',   style: 'secondary' },
        { label: '🏠 Menu principal',        action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'TYPES_CONGE': {
      botText: '📋 **Types de congés**\n\n• 🏖️ **Congé payé** : jours annuels\n• 🤒 **Congé maladie** : justificatif médical requis\n• 💼 **Congé sans solde** : non rémunéré',
      buttons: [
        { label: '📝 Faire une demande', action: 'DEMANDE_CONGE', style: 'primary'   },
        { label: '🏠 Menu principal',    action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'SOLDE_CONGE': {
      botText: '📊 **Solde de congés**\n\nVisible dans **"Demandes de congés"** → votre solde par type :\n• Jours accordés\n• Jours utilisés\n• Jours restants\n\nPour toute question, contactez votre admin.',
      buttons: [
        { label: '📝 Faire une demande',   action: 'DEMANDE_CONGE', style: 'primary'   },
        { label: '📧 Contacter l\'admin',  action: 'CONTACT_ADMIN', style: 'secondary' },
        { label: '🏠 Menu principal',      action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'STATUT_CONGE': {
      botText: '🔄 **Statut de votre demande**\n\n• 🟡 **En attente** : pas encore traitée\n• ✅ **Approuvé** : congé validé\n• ❌ **Refusé** : voir commentaire admin\n\nVous êtes notifié dès une réponse.',
      buttons: [
        { label: '✅ Compris !',      action: 'CONGE_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',    style: 'secondary' },
      ]
    },

    'CONGE_REFUSE': {
      botText: '❌ **Demande refusée**\n\nVotre admin a laissé un **commentaire** expliquant la raison.\n\nVous pouvez :\n• Soumettre une nouvelle demande avec d\'autres dates\n• Contacter directement votre admin',
      buttons: [
        { label: '📝 Nouvelle demande',    action: 'DEMANDE_CONGE', style: 'primary'   },
        { label: '📧 Contacter l\'admin',  action: 'CONTACT_ADMIN', style: 'secondary' },
      ]
    },

    'CONGE_MALADIE': {
      botText: '🤒 **Congé maladie**\n\n1️⃣ Soumettez la demande avec le type **"Maladie"**\n2️⃣ **Joignez votre arrêt de travail** (PDF/image)\n3️⃣ L\'admin valide après réception\n\n⚠️ Sans justificatif, la demande peut être refusée.',
      buttons: [
        { label: '📝 Soumettre',      action: 'DEMANDE_CONGE', style: 'primary'   },
        { label: '🏠 Menu principal', action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'RAPPORT_MENU': {
      botText: '📊 **Rapports de travail**\n\nQue souhaitez-vous savoir ?',
      buttons: [
        { label: '📝 Comment remplir ?',       action: 'COMMENT_RAPPORT', style: 'primary'   },
        { label: '📁 Voir mes rapports',       action: 'VOIR_RAPPORTS',   style: 'secondary' },
        { label: '❓ J\'ai oublié de remplir', action: 'OUBLI_RAPPORT',   style: 'secondary' },
        { label: '🏠 Menu principal',          action: 'WELCOME',         style: 'secondary' },
      ]
    },

    'COMMENT_RAPPORT': {
      botText: '📝 **Remplir un rapport**\n\nSoumis automatiquement avant chaque sortie :\n\n1️⃣ Cliquez **"Pointer sortie"**\n2️⃣ Sélectionnez le(s) **projet(s)**\n3️⃣ Décrivez votre travail\n4️⃣ Indiquez les **heures par projet**\n5️⃣ Soumettez — sortie enregistrée simultanément',
      buttons: [
        { label: '✅ Compris !',      action: 'RAPPORT_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',      style: 'secondary' },
      ]
    },

    'VOIR_RAPPORTS': {
      botText: '📁 **Voir vos rapports**\n\nMenu → **"Rapports"** :\n• Historique de tous vos rapports\n• Filtres par période et par projet\n• Détail de chaque journée',
      buttons: [
        { label: '✅ Compris !',      action: 'RAPPORT_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',      style: 'secondary' },
      ]
    },

    'OUBLI_RAPPORT': {
      botText: '⚠️ **Rapport non soumis**\n\n• Journée clôturée à **18h00** sans rapport\n• Impossible de soumettre après coup depuis l\'interface\n\nContactez votre admin pour régulariser.',
      buttons: [
        { label: '📧 Contacter l\'admin', action: 'CONTACT_ADMIN', style: 'primary'   },
        { label: '🏠 Menu principal',     action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'FAQ_MENU': {
      botText: '❓ **Questions fréquentes**',
      buttons: [
        { label: '🔋 Impact sur la batterie',     action: 'BATTERY_INFO',   style: 'secondary' },
        { label: '🔒 Données & confidentialité',  action: 'PRIVACY',        style: 'secondary' },
        { label: '📡 Que surveille IOWATCH ?',    action: 'WHAT_MONITORED', style: 'secondary' },
        { label: '🔄 Mettre à jour l\'agent',     action: 'UPDATE_AGENT',   style: 'secondary' },
        { label: '🗑️ Désinstaller l\'agent',      action: 'UNINSTALL',      style: 'secondary' },
        { label: '🏠 Menu principal',             action: 'WELCOME',        style: 'secondary' },
      ]
    },

    'BATTERY_INFO': {
      botText: '🔋 **Impact sur la batterie**\n\n• Moins de **1% du CPU**\n• Captures d\'écran : toutes les **15 minutes**\n• Impact batterie : **quasi imperceptible**\n\nAucun ralentissement ressenti.',
      buttons: [
        { label: '✅ Parfait !',      action: 'FAQ_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',  style: 'secondary' },
      ]
    },

    'PRIVACY': {
      botText: '🔒 **Données & confidentialité**\n\n✅ **Collecté :**\n• Captures d\'écran (15 min)\n• Mouvements souris\n• Heures connexion\n\n🚫 **Non collecté :**\n• Fichiers personnels\n• Emails et messages\n• Historique privé\n\nDonnées chiffrées, accessibles uniquement à votre entreprise.',
      buttons: [
        { label: '✅ Compris !',      action: 'FAQ_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',  style: 'secondary' },
      ]
    },

    'WHAT_MONITORED': {
      botText: '📡 **Ce que surveille IOWATCH**\n\n✅ **Oui :**\n• Captures d\'écran périodiques\n• Activité clavier/souris\n• Temps de connexion\n• Applications actives\n\n🚫 **Non :**\n• Fichiers personnels\n• Navigation privée\n• Communications privées',
      buttons: [
        { label: '✅ D\'accord !',    action: 'FAQ_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',  style: 'secondary' },
      ]
    },

    'UPDATE_AGENT': {
      botText: '🔄 **Mise à jour de l\'agent**\n\nMise à jour **automatique** disponible.\n\nForcer une mise à jour :\n1️⃣ Clic droit icône IOWATCH\n2️⃣ "Vérifier les mises à jour"\n3️⃣ Redémarrez si demandé',
      buttons: [
        { label: '✅ Compris !',      action: 'FAQ_MENU', style: 'success'   },
        { label: '🏠 Menu principal', action: 'WELCOME',  style: 'secondary' },
      ]
    },

    'UNINSTALL': {
      botText: '🗑️ **Désinstaller l\'agent**\n\n⚠️ Nécessite l\'accord de votre admin.\n\n• **Windows :** Panneau de configuration → Programmes → IOWATCH\n• **macOS :** Glisser dans la Corbeille depuis Applications\n• **Linux :** `sudo dpkg -r iowatch`',
      buttons: [
        { label: '📧 Informer l\'admin', action: 'CONTACT_ADMIN', style: 'danger'    },
        { label: '🏠 Menu principal',    action: 'WELCOME',       style: 'secondary' },
      ]
    },

    'CONTACT_ADMIN': {
      botText: '📧 **Contacter votre administrateur**\n\nDepuis votre tableau de bord :\n\n1️⃣ Cliquez **"Contacter l\'administrateur"** (haut à droite)\n2️⃣ Remplissez sujet et message\n3️⃣ Choisissez la priorité\n4️⃣ Envoyez — notifié immédiatement',
      buttons: [
        { label: '✅ Compris !',        action: 'WELCOME', style: 'success'   },
        { label: '🔧 Support technique', action: 'SUPPORT', style: 'secondary' },
      ]
    },

    'SUPPORT': {
      botText: '🔧 **Support technique IOWATCH**\n\n• 📧 **Email :** support@iowatch.io\n• 🕐 **Horaires :** Lun-Ven, 9h-18h\n\nPrécisez :\n• Votre OS et version\n• Le message d\'erreur exact\n• Les étapes effectuées',
      buttons: [
        { label: '🏠 Menu principal', action: 'WELCOME', style: 'secondary' },
      ]
    },

    'WHAT_IS_AGENT': {
      botText: '🤖 **Pourquoi installer l\'agent ?**\n\nL\'agent IOWATCH permet à votre entreprise de :\n\n• Suivre votre **présence** à distance\n• Générer des **rapports automatiques**\n• Mesurer le **temps actif** par projet\n• Prendre des **captures d\'écran** (15 min)\n\nC\'est l\'outil central du système de télétravail.',
      buttons: [
        { label: '🚀 Installer maintenant', action: 'CHOOSE_OS', style: 'primary'   },
        { label: '🔒 Confidentialité ?',    action: 'PRIVACY',   style: 'secondary' },
        { label: '🏠 Retour',              action: 'WELCOME',   style: 'secondary' },
      ]
    },
  };

  private keywordMap: { keywords: string[]; action: string }[] = [
    { keywords: ['install', 'télécharger', 'download', 'agent', 'setup'],      action: 'CHOOSE_OS'          },
    { keywords: ['pointer', 'arrivée', 'pointage', 'présence', 'clock'],       action: 'POINTAGE_MENU'      },
    { keywords: ['sortie', 'partir', 'départ', 'quitter'],                     action: 'POINTAGE_SORTIE'    },
    { keywords: ['retard', 'en retard', 'tardif'],                             action: 'RETARD_INFO'        },
    { keywords: ['congé', 'vacances', 'absence', 'jour off'],                  action: 'CONGE_MENU'         },
    { keywords: ['maladie', 'médical', 'médecin', 'arrêt', 'malade'],          action: 'CONGE_MALADIE'      },
    { keywords: ['pause', 'café', 'déjeuner', 'repos', 'break'],               action: 'PAUSE_MENU'         },
    { keywords: ['rapport', 'compte rendu', 'activité', 'journalier'],         action: 'RAPPORT_MENU'       },
    { keywords: ['batterie', 'cpu', 'performance', 'lent', 'ressource'],       action: 'BATTERY_INFO'       },
    { keywords: ['données', 'confidentialité', 'vie privée', 'espionner'],     action: 'PRIVACY'            },
    { keywords: ['surveille', 'capture', 'screenshot', 'monitore'],            action: 'WHAT_MONITORED'     },
    { keywords: ['windows', 'win', '.exe'],                                    action: 'DOWNLOAD_WIN'       },
    { keywords: ['mac', 'macos', 'apple', '.dmg'],                             action: 'DOWNLOAD_MAC'       },
    { keywords: ['linux', 'ubuntu', 'debian', '.sh', '.deb'],                  action: 'DOWNLOAD_LINUX'     },
    { keywords: ['erreur', 'problème', 'bug', 'marche pas', 'fonctionne pas'], action: 'SUPPORT'            },
    { keywords: ['antivirus', 'bloqué', 'sécurité', 'defender'],              action: 'WIN_ANTIVIRUS'      },
    { keywords: ['désinstaller', 'supprimer', 'enlever', 'uninstall'],         action: 'UNINSTALL'          },
    { keywords: ['solde', 'jours restants', 'combien de jours'],               action: 'SOLDE_CONGE'        },
    { keywords: ['contacter', 'admin', 'administrateur', 'contact'],           action: 'CONTACT_ADMIN'      },
    { keywords: ['support', 'aide', 'help', 'assistance'],                     action: 'SUPPORT'            },
    { keywords: ['oublié', 'oubli', 'oublier'],                               action: 'OUBLI_POINTAGE'     },
    { keywords: ['projet', 'tâche', 'mission', 'affecter'],                   action: 'PAS_PROJET'         },
    { keywords: ['mettre à jour', 'update', 'version', 'mise à jour'],        action: 'UPDATE_AGENT'       },
  ];

  private installationKeywordMap: { keywords: string[]; action: string }[] = [
    { keywords: ['installer', 'installation', 'agent', 'setup', 'telecharger', 'download', 'exe'], action: 'CHOOSE_OS' },
    { keywords: ['windows', 'defender', 'securite', 'autorisation', 'bloque', 'antivirus'], action: 'WIN_ANTIVIRUS' },
    { keywords: ['code', 'configurer', 'activer', 'nom incorrect'], action: 'CONFIG_AGENT' },
    { keywords: ['deconnecte', 'connexion', 'connecte', 'statut'], action: 'DISCONNECTED' },
    { keywords: ['support', 'aide', 'probleme', 'erreur', 'bug'], action: 'SUPPORT' }
  ];

  constructor(private sanitizer: DomSanitizer) {}

  formatText(text: string): SafeHtml {
    let formatted = text
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code style="background:#f0f4fe;color:#3a4bf0;padding:1px 5px;border-radius:4px;font-size:0.85em;font-family:monospace;">$1</code>')
      .replace(/\n/g, '<br>');
    return this.sanitizer.bypassSecurityTrustHtml(formatted);
  }

  ngOnInit(): void {
    this.triggerBotResponse(this.mode === 'installation' ? 'INSTALL_WELCOME' : 'WELCOME');
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll) {
      this.scrollToBottom();
      this.shouldScroll = false;
    }
  }

  triggerBotResponse(action: string): void {
    if (this.mode === 'installation') {
      if (action === 'WELCOME') action = 'INSTALL_WELCOME';
      if (['POINTAGE_MENU', 'CONGE_MENU', 'PAUSE_MENU', 'RAPPORT_MENU', 'FAQ_MENU', 'CONTACT_ADMIN'].includes(action)) {
        action = 'INSTALL_HELP';
      }
    }
    const flow = this.flowMap[action];
    if (!flow) return;
    this.isTyping = true;
    setTimeout(() => {
      this.isTyping = false;
      this.messages.push({
        from   : 'bot',
        text   : flow.botText,
        time   : this.getTime(),
        buttons: flow.buttons
      });
      this.shouldScroll = true;
      if (!this.isOpen) this.unreadCount++;
    }, 600);
  }

  onButtonClick(button: ChatButton): void {
    this.messages.push({ from: 'user', text: button.label, time: this.getTime() });
    this.shouldScroll = true;
    this.triggerBotResponse(button.action);
  }

  sendMessage(): void {
    if (!this.userInput.trim()) return;
    const text = this.userInput.trim();
    this.messages.push({ from: 'user', text, time: this.getTime() });
    this.userInput    = '';
    this.shouldScroll = true;
    const lower   = text.toLowerCase();
    const map = this.mode === 'installation' ? this.installationKeywordMap : this.keywordMap;
    const matched = map.find(k => k.keywords.some(kw => lower.includes(kw)));
    this.triggerBotResponse(matched ? matched.action : 'SUPPORT');
  }

  toggleChat() {
    this.isOpen = !this.isOpen;
    if (this.isOpen) this.unreadCount = 0;
  }

  minimize() { this.isMinimized = true; this.isOpen = false; }
  close()    { this.isOpen = false; this.isMinimized = false; }

  onEnter(event: KeyboardEvent): void {
    if (event.key === 'Enter') this.sendMessage();
  }

  private getTime(): string {
    return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  private scrollToBottom(): void {
    try {
      this.messagesContainer.nativeElement.scrollTop =
        this.messagesContainer.nativeElement.scrollHeight;
    } catch {}
  }
}
