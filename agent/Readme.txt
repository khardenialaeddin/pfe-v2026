============================================================
   IOWatch Agent v2.0
   Guide d'installation et d'utilisation
============================================================

POUR L'ADMINISTRATEUR (développeur)
─────────────────────────────────────────────────────────────

Étape 1 — Prérequis
   • Installer Python 3.11 : https://python.org/downloads
   • ✅ Cocher "Add Python to PATH" pendant l'installation

Étape 2 — Build
   • Double-cliquer sur build.bat
   • Attendre la fin du processus
   • Installeur généré : Output\IOWatch-Agent-Setup.exe

Étape 3 — Distribution
   • Envoyer IOWatch-Agent-Setup.exe à chaque employé
   • Un seul exe pour tous les employés
   • Chaque employé se connecte avec ses propres identifiants


POUR L'EMPLOYÉ
─────────────────────────────────────────────────────────────

Étape 1 — Installation
   • Double-cliquer sur IOWatch-Agent-Setup.exe
   • Suivre les instructions (bouton Suivant)
   • L'agent s'installe dans : C:\Users\<vous>\AppData\Local\IOWatch\

Étape 2 — Première connexion
   • L'agent démarre automatiquement après installation
   • Une fenêtre de connexion apparaît
   • Entrer votre email et mot de passe IOWatch
   • Cliquer "Se connecter"
   • La config est sauvegardée → plus besoin de se connecter

Étape 3 — Utilisation quotidienne
   • L'agent démarre automatiquement à chaque allumage du PC
   • Il attend votre pointage d'arrivée (sur le site web)
   • Dès que vous pointez → surveillance démarre automatiquement
   • Dès que vous pointez la sortie → surveillance s'arrête


CE QUE FAIT L'AGENT
─────────────────────────────────────────────────────────────

   📸 Screenshot toutes les 20 minutes
      → Compare avec la capture précédente
      → Calcule un taux de similarité
      → Alerte admin si >= 95% (écran inactif)
      → L'image n'est PAS envoyée (respect vie privée)

   🖱️ Vérification souris chaque minute
      → Détecte si la souris ne bouge pas
      → Alerte admin après 10 min d'inactivité

   📡 Commande admin en temps réel
      → L'admin peut demander une capture manuelle
      → L'agent répond immédiatement


DÉSINSTALLER
─────────────────────────────────────────────────────────────
   • Panneau de configuration → Programmes → IOWatch Agent
   • Ou : Menu Démarrer → IOWatch → Désinstaller

============================================================