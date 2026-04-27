# ============================================================
#   IOWatch Agent 
# ============================================================

import time
import threading
import requests
import pyautogui
import socketio
import os
import tkinter as tk
from tkinter import scrolledtext
from datetime import datetime
from PIL import Image

# ─────────────────────────────────────────────────────────────
#   CONFIGURATION
# ─────────────────────────────────────────────────────────────

STRAPI_URL          = "http://localhost:1337"
SOCKET_URL          = "http://localhost:1337"
SCREENSHOT_INTERVAL = 900   
MOUSE_INTERVAL      = 600   
INACTIVITE_SEUIL    = 15   
SIMILARITE_SEUIL    = 95

# ─────────────────────────────────────────────────────────────
#   ÉTAT GLOBAL
# ─────────────────────────────────────────────────────────────
config                    = {}
agent_actif               = False
en_pause                  = False
current_journee_id        = None
current_pause_id          = None          # ✅ NOUVEAU — ID pause en cours
derniere_capture_pixels   = None
derniere_pos_souris       = None
derniere_activite_time    = None
alerte_inactivite_envoyee = False
stop_event                = threading.Event()

# ─────────────────────────────────────────────────────────────
#   INTERFACE GRAPHIQUE
# ─────────────────────────────────────────────────────────────
root        = None
log_widget  = None
status_var  = None
employe_var = None

def fermer_application():
    global agent_actif, en_pause
    if agent_actif or en_pause:
        ajouter_log(" Fermeture interdite — surveillance en cours", "error")
        ajouter_log("   → Pointez votre sortie avant de fermer l'agent", "warning")
        if root:
            root.after(0, lambda: root.lift())
        return
 
    ajouter_log(" Fermeture de l'agent...", "warning")
    try:
        sio.emit("agent_statut", {
            "employeId" : config.get("employeId"),
            "connecte"  : False,
            "installe"  : True,
            "actif"     : False,
            "en_pause"  : False,
            "heure"     : datetime.now().strftime("%H:%M:%S")
        })
        # ✅ Signal dédié fermeture propre
        sio.emit("agent_ferme", {
            "employeId": config.get("employeId"),
            "heure"    : datetime.now().strftime("%H:%M:%S")
        })
        time.sleep(0.4)
        sio.disconnect()
    except Exception:
        pass
    try:
        root.destroy()
    except Exception:
        pass
    os._exit(0)
 

def creer_interface():
    global root, log_widget, status_var, employe_var

    root = tk.Tk()
    root.title("🛡️ IOWatch Agent")
    root.geometry("700x520")
    root.configure(bg="#0f172a")
    root.resizable(True, True)

    root.update_idletasks()
    x = (root.winfo_screenwidth()  // 2) - 350
    y = (root.winfo_screenheight() // 2) - 260
    root.geometry(f"700x520+{x}+{y}")

    frame_header = tk.Frame(root, bg="#0f172a", pady=12)
    frame_header.pack(fill="x", padx=20)

    tk.Label(frame_header, text="🛡️  IOWatch Agent",
             font=("Segoe UI", 16, "bold"), fg="white", bg="#0f172a").pack(side="left")

    status_var = tk.StringVar(value=" Connexion...")
    tk.Label(frame_header, textvariable=status_var,
             font=("Segoe UI", 9), fg="#f59e0b", bg="#0f172a").pack(side="right", padx=10)

    frame_info = tk.Frame(root, bg="#1e293b", pady=8, padx=16)
    frame_info.pack(fill="x", padx=20, pady=(0, 8))

    tk.Label(frame_info, text="Employé :", font=("Segoe UI", 9, "bold"),
             fg="#94a3b8", bg="#1e293b").pack(side="left")

    employe_var = tk.StringVar(value="Non connecté")
    tk.Label(frame_info, textvariable=employe_var,
             font=("Segoe UI", 9), fg="white", bg="#1e293b").pack(side="left", padx=8)

    frame_logs = tk.Frame(root, bg="#0f172a")
    frame_logs.pack(fill="both", expand=True, padx=20, pady=(0, 8))

    tk.Label(frame_logs, text=" Logs en temps réel",
             font=("Segoe UI", 9, "bold"), fg="#64748b", bg="#0f172a").pack(anchor="w", pady=(0, 4))

    log_widget = scrolledtext.ScrolledText(
        frame_logs, font=("Consolas", 9), bg="#1e293b", fg="#e2e8f0",
        relief="flat", wrap=tk.WORD, state="disabled", cursor="arrow"
    )
    log_widget.pack(fill="both", expand=True)

    for tag, color in [("info","#94a3b8"),("success","#22c55e"),("warning","#f59e0b"),
                       ("error","#ef4444"),("capture","#3b82f6"),("alerte","#f97316"),("pause","#a855f7")]:
        log_widget.tag_config(tag, foreground=color)

    frame_footer = tk.Frame(root, bg="#0f172a", pady=8)
    frame_footer.pack(fill="x", padx=20)

    tk.Label(frame_footer,
             text=f"Strapi: {STRAPI_URL}  |  Screenshot: {SCREENSHOT_INTERVAL}s  |  Inactivité: {INACTIVITE_SEUIL}min",
             font=("Segoe UI", 8), fg="#475569", bg="#0f172a").pack(side="left")

    tk.Button(frame_footer, text=" Vider", font=("Segoe UI", 8),
              fg="#94a3b8", bg="#1e293b", relief="flat", cursor="hand2",
              command=vider_logs).pack(side="right")

    root.protocol("WM_DELETE_WINDOW", fermer_application)

    ajouter_log("="*50, "info")
    ajouter_log(" IOWatch Agent démarré", "success")
    ajouter_log(f"   Strapi: {STRAPI_URL}", "info")
    ajouter_log("="*50, "info")

def ajouter_log(message, type_log="info"):
    global log_widget, root
    if log_widget is None:
        print(message)
        return
    def _update():
        try:
            heure = datetime.now().strftime("%H:%M:%S")
            log_widget.config(state="normal")
            log_widget.insert(tk.END, f"[{heure}] {message}\n", type_log)
            log_widget.see(tk.END)
            log_widget.config(state="disabled")
        except Exception:
            pass
    if root:
        root.after(0, _update)

def vider_logs():
    if log_widget:
        log_widget.config(state="normal")
        log_widget.delete(1.0, tk.END)
        log_widget.config(state="disabled")

def update_status(message, color="#f59e0b"):
    if status_var and root:
        root.after(0, lambda: status_var.set(message))

def update_employe(nom):
    if employe_var and root:
        root.after(0, lambda: employe_var.set(nom))

# ─────────────────────────────────────────────────────────────
#   HELPER
# ─────────────────────────────────────────────────────────────
def ids_egaux(id1, id2):
    try:
        return int(id1) == int(id2)
    except (TypeError, ValueError):
        return False

# ─────────────────────────────────────────────────────────────
#   ✅ VÉRIFIER JOURNÉE + PAUSE ACTIVE AU DÉMARRAGE
# ─────────────────────────────────────────────────────────────
def verifier_journee_active():
    """
    Appelé au démarrage (connect socket).
    Restaure l'état complet : actif OU en pause selon la BDD.
    """
    global current_pause_id

    try:
        ajouter_log(" Vérification journée active...", "info")

        today = datetime.now().strftime("%Y-%m-%d")
        debut = f"{today}T00:00:00.000Z"
        fin   = f"{today}T23:59:59.000Z"

        res = requests.get(
            f"{STRAPI_URL}/api/journees"
            f"?filters[dateDebut][$gte]={debut}"
            f"&filters[dateDebut][$lte]={fin}"
            f"&filters[dateFin][$null]=true"
            f"&populate[employe][fields][0]=nomComplet"
            f"&populate[employe][fields][1]=id"
            f"&populate[pauses][fields][0]=DateDebut"
            f"&populate[pauses][fields][1]=dateFin"
            f"&populate[pauses][fields][2]=statut"
            f"&populate[pauses][fields][3]=id"
            f"&pagination[limit]=1",
            timeout=10
        )

        if res.status_code != 200:
            ajouter_log(f" Impossible de vérifier : {res.status_code}", "warning")
            update_status(" En attente du pointage...", "#f59e0b")
            return

        data = res.json().get("data", [])
        if not data:
            ajouter_log(" Aucune journée active — en attente du pointage", "info")
            update_status(" En attente du pointage...", "#f59e0b")
            return

        journee     = data[0]
        journee_id  = journee.get("id")
        employe_raw = journee.get("employe")
        emp_id, emp_nom = None, "Inconnu"

        if isinstance(employe_raw, dict):
            emp_id  = employe_raw.get("id")
            emp_nom = employe_raw.get("nomComplet", "Inconnu")
            if emp_id is None and "data" in employe_raw:
                inner   = employe_raw["data"] or {}
                emp_id  = inner.get("id")
                emp_nom = (inner.get("attributes", inner)).get("nomComplet", "Inconnu")

        if not emp_id or not journee_id:
            ajouter_log("⚠️ Journée trouvée mais données incomplètes", "warning")
            update_status("⏳ En attente du pointage...", "#f59e0b")
            return

        # ✅ Vérifier si une pause est en cours (Approuvé + dateFin dans le futur)
        pauses = journee.get("pauses", [])
        now    = datetime.now()
        pause_active = None

        for p in pauses:
            statut   = p.get("statut", "")
            date_fin_str = p.get("dateFin")
            if statut == "Approuvé" and date_fin_str:
                date_fin = datetime.fromisoformat(date_fin_str.replace("Z", "+00:00"))
                # Comparer sans timezone (local naive)
                date_fin_naive = date_fin.replace(tzinfo=None)
                if date_fin_naive > now:
                    pause_active = p
                    break

        ajouter_log(f"Journée active — {emp_nom} (ID: {emp_id})", "success")

        if pause_active:
            current_pause_id = pause_active.get("id")
            date_fin_str     = pause_active.get("dateFin")
            ajouter_log(f" Pause détectée — fin prévue : {date_fin_str}", "pause")
            ajouter_log(" Reprise en mode PAUSE...", "pause")
            threading.Thread(
                target=charger_employe_et_demarrer,
                args=(emp_id, journee_id, True),  # True = en_pause
                daemon=True
            ).start()
        else:
            ajouter_log(" Reprise en mode ACTIF...", "success")
            threading.Thread(
                target=charger_employe_et_demarrer,
                args=(emp_id, journee_id, False),
                daemon=True
            ).start()

    except requests.exceptions.ConnectionError:
        ajouter_log("❌ Strapi inaccessible — retry 10s", "error")
        time.sleep(10)
        verifier_journee_active()
    except Exception as e:
        ajouter_log(f"❌ Erreur vérification journée : {e}", "error")
        update_status("⏳ En attente du pointage...", "#f59e0b")

# ─────────────────────────────────────────────────────────────
#   SOCKET.IO
# ─────────────────────────────────────────────────────────────
sio = socketio.Client(
    reconnection=True,
    reconnection_attempts=0,
    reconnection_delay=5,
    reconnection_delay_max=30
)

@sio.event
def connect():
    ajouter_log("🔌 Socket connecté au serveur", "success")
    update_status("🔌 Connecté — Vérification journée...", "#f59e0b")

    # ✅ Émettre agent_pret sans employeId (pas encore chargé)
    sio.emit("agent_pret", {
        "message": "Agent connecté — vérification journée en cours",
        "heure"  : datetime.now().strftime("%H:%M:%S")
    })

    # ✅ Vérifier journée active → va charger l'employé et émettre agent_statut avec employeId
    threading.Thread(target=verifier_journee_active, daemon=True).start()

@sio.event
def disconnect():
    ajouter_log("⚠️ Socket déconnecté — reconnexion...", "warning")
    update_status("⚠️ Déconnecté", "#ef4444")

# ✅ Ping amélioré — répond avec en_pause=True si pause active
@sio.on("ping_agent")
def on_ping(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        return
    sio.emit("pong_agent", {
        "employeId" : config.get("employeId"),
        "journeeId" : current_journee_id,
        "connecte"  : True,
        "actifEmploye": agent_actif and not en_pause,
        "en_pause"  : en_pause,           # ✅ NOUVEAU
        "pauseId"   : current_pause_id,   # ✅ NOUVEAU
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

@sio.on("demande_capture")
def on_demande_capture(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        return
    if not agent_actif:
        ajouter_log("⚠️ Capture ignorée — agent inactif", "warning")
        sio.emit("capture_refusee", {"employeId": config.get("employeId"), "raison": "Agent inactif"})
        return
    ajouter_log("📸 Capture manuelle demandée par admin", "capture")
    threading.Thread(target=prendre_screenshot, args=("admin_request",), daemon=True).start()

@sio.on("demarrer_agent")
def on_demarrer(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    j_id   = data.get("journeeId") if isinstance(data, dict) else None

    if not emp_id or not j_id:
        ajouter_log("⚠️ Signal reçu mais IDs manquants", "warning")
        return

    if root:
        root.after(0, lambda: (root.deiconify(), root.lift()))

    # Un même signal peut être renvoyé plusieurs fois par le serveur.
    # Si l'agent surveille déjà ce même employé pour la même journée,
    # on l'ignore silencieusement pour éviter le faux warning en boucle.
    if (
        agent_actif
        and ids_egaux(config.get("employeId"), emp_id)
        and ids_egaux(current_journee_id, j_id)
    ):
        return

    # Si l'employé est le même mais que la journée a changé, on repart
    # sur un état propre avant de relancer la surveillance.
    if agent_actif and ids_egaux(config.get("employeId"), emp_id):
        ajouter_log("🔄 Nouvelle journée détectée — redémarrage surveillance", "info")
        arreter_surveillance()

    ajouter_log(f"▶️ Signal DÉMARRAGE — emp: {emp_id} journée: {j_id}", "success")
    threading.Thread(target=charger_employe_et_demarrer, args=(emp_id, j_id, False), daemon=True).start()



@sio.on("arreter_agent")
def on_arreter(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        return
    ajouter_log("⏹️ Signal ARRÊT reçu", "warning")
    if root:
        root.after(0, lambda: root.iconify())
    threading.Thread(target=arreter_surveillance, daemon=True).start()


#gestion d'affichage de l'agent 
@sio.on("show_console")
def on_show_console(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and config.get("employeId") and not ids_egaux(emp_id, config.get("employeId")):
        return
    ajouter_log("🖥️ Fenêtre demandée depuis le web", "info")
    if root:
        def _afficher():
            root.deiconify()
            root.lift()
            root.focus_force()
        root.after(0, _afficher)

@sio.on("fermer_agent")
def on_fermer_agent(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and config.get("employeId") and not ids_egaux(emp_id, config.get("employeId")):
        return
 
    if agent_actif or en_pause:
        ajouter_log("🚫 Fermeture web bloquée — pointez votre sortie", "error")
        try:
            sio.emit("fermeture_bloquee", {
                "employeId": config.get("employeId"),
                "raison"   : "Surveillance en cours — pointez votre sortie avant de fermer l'agent"
            })
        except Exception:
            pass
        if root:
            def _lift():
                root.deiconify()
                root.lift()
                root.focus_force()
            root.after(0, _lift)
        return
 
    ajouter_log("🔴 Fermeture demandée depuis le web", "warning")
    if root:
        root.after(0, fermer_application)
 

# gestion des pauses
@sio.on("pause_debut")
def on_pause_debut(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        return
    if not agent_actif:
        ajouter_log("⚠️ pause_debut ignoré — agent inactif", "warning")
        return
    ajouter_log("☕ Suspension surveillance — Pause", "pause")
    threading.Thread(target=suspendre_surveillance, daemon=True).start()

@sio.on("pause_fin")
def on_pause_fin(data):
    global current_pause_id
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        return

    if agent_actif:
        ajouter_log("▶️ pause_fin reçu — surveillance déjà active", "info")
        return

    current_pause_id = None
    ajouter_log("▶️ Reprise surveillance — Fin de pause", "success")
    threading.Thread(target=reprendre_surveillance, daemon=True).start()
# ─────────────────────────────────────────────────────────────
#   CHARGER EMPLOYÉ
# ─────────────────────────────────────────────────────────────
def charger_employe_et_demarrer(emp_id, journee_id, demarrer_en_pause=False):
    global config, current_journee_id

    try:
        ajouter_log(f"🔍 Chargement employé ID: {emp_id}...", "info")

        res = requests.get(
            f"{STRAPI_URL}/api/employes?filters[id][$eq]={emp_id}&populate=compte",
            timeout=10
        )

        if res.status_code != 200:
            ajouter_log(f"❌ Erreur Strapi : {res.status_code}", "error")
            return

        data = res.json().get("data", [])
        if not data:
            ajouter_log(f"❌ Employé ID {emp_id} introuvable", "error")
            return

        employe = data[0]
        config = {
            "employeId" : employe.get("id"),
            "documentId": employe.get("documentId"),
            "employeNom": employe.get("nomComplet"),
        }
        current_journee_id = journee_id

        ajouter_log(f"✅ Employé : {config['employeNom']} (ID: {config['employeId']})", "success")
        update_employe(f"{config['employeNom']} (ID: {config['employeId']})")

        # ✅ Maintenant émettre agent_statut avec employeId connu
        sio.emit("agent_statut", {
            "employeId" : config.get("employeId"),
            "employeNom": config.get("employeNom"),
            "connecte"  : True,
            "installe"  : True,
            "actif"     : False,
            "journeeId" : current_journee_id,
            "en_pause"  : demarrer_en_pause,
            "heure"     : datetime.now().strftime("%H:%M:%S")
        })

        if demarrer_en_pause:
            # ✅ Restaurer l'état pause sans redémarrer les threads de capture
            suspendre_surveillance_silencieux()
        else:
            demarrer_surveillance()

    except requests.exceptions.ConnectionError:
        ajouter_log("❌ Strapi inaccessible", "error")
    except Exception as e:
        ajouter_log(f"❌ Erreur chargement : {e}", "error")

# ─────────────────────────────────────────────────────────────
#   SURVEILLANCE
# ─────────────────────────────────────────────────────────────
def demarrer_surveillance():
    global agent_actif, stop_event, en_pause
    global derniere_capture_pixels, derniere_pos_souris
    global derniere_activite_time, alerte_inactivite_envoyee

    if agent_actif:
        return

    agent_actif               = True
    en_pause                  = False
    # ✅ Toujours créer un nouveau stop_event propre
    stop_event                = threading.Event()
    derniere_capture_pixels   = None
    derniere_pos_souris       = None
    derniere_activite_time    = datetime.now()
    alerte_inactivite_envoyee = False

    ajouter_log("="*45, "success")
    ajouter_log("▶️  SURVEILLANCE DÉMARRÉE", "success")
    ajouter_log(f"   Employé : {config.get('employeNom')}", "success")
    ajouter_log("="*45, "success")

    update_status(f"▶️ Actif — {config.get('employeNom')}", "#22c55e")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "connecte"  : True,
        "installe"  : True,
        "actif"     : True,
        "journeeId" : current_journee_id,
        "en_pause"  : False,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

    prendre_screenshot(raison="pointage_arrivee")
    verifier_souris()

    threading.Thread(target=loop_screenshot, daemon=True).start()
    threading.Thread(target=loop_souris, daemon=True).start()

def arreter_surveillance():
    global agent_actif, config, en_pause, current_journee_id, current_pause_id

    if not agent_actif and not en_pause:
        return

    agent_actif        = False
    en_pause           = False
    current_journee_id = None
    current_pause_id   = None
    stop_event.set()

    ajouter_log("="*45, "warning")
    ajouter_log("⏹️  SURVEILLANCE ARRÊTÉE", "warning")
    ajouter_log("⏳ En attente du prochain pointage...", "warning")
    ajouter_log("="*45, "warning")

    update_status("⏳ En attente du pointage...", "#f59e0b")
    update_employe("Non connecté")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "connecte"  : True,
        "installe"  : True,
        "actif"     : False,
        "journeeId" : current_journee_id,
        "en_pause"  : False,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })
    config = {}

def suspendre_surveillance():
    """Appelé quand la pause commence (signal socket)."""
    global agent_actif, en_pause

    if not agent_actif:
        return

    agent_actif = False
    en_pause    = True
    stop_event.set()  # ✅ Arrêter les threads de capture

    ajouter_log("="*45, "pause")
    ajouter_log("☕ SURVEILLANCE SUSPENDUE", "pause")
    ajouter_log(f"   Employé : {config.get('employeNom')}", "pause")
    ajouter_log("="*45, "pause")

    update_status(f"☕ Pause — {config.get('employeNom')}", "#a855f7")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "connecte"  : True,
        "installe"  : True,
        "actif"     : False,
        "journeeId" : current_journee_id,
        "en_pause"  : True,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

def suspendre_surveillance_silencieux():
    """
    ✅ NOUVEAU — Appelé au redémarrage si pause détectée en BDD.
    Restaure l'état pause sans tuer des threads qui ne tournent pas.
    """
    global agent_actif, en_pause

    agent_actif = False
    en_pause    = True
    # ✅ NE PAS set stop_event — les threads ne tournent pas encore

    ajouter_log("="*45, "pause")
    ajouter_log("☕ ÉTAT PAUSE RESTAURÉ (redémarrage)", "pause")
    ajouter_log(f"   Employé : {config.get('employeNom')}", "pause")
    ajouter_log("   Retournez à votre poste pour terminer la pause", "pause")
    ajouter_log("="*45, "pause")

    update_status(f"☕ Pause restaurée — {config.get('employeNom')}", "#a855f7")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "connecte"  : True,
        "installe"  : True,
        "actif"     : False,
        "journeeId" : current_journee_id,
        "en_pause"  : True,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

def reprendre_surveillance():
    global agent_actif, stop_event, en_pause
    global derniere_capture_pixels, derniere_pos_souris
    global derniere_activite_time, alerte_inactivite_envoyee

    if agent_actif:
        return
    if not en_pause:
        return

    agent_actif               = True
    en_pause                  = False
    # ✅ Nouveau stop_event propre — l'ancien était peut-être set
    stop_event                = threading.Event()
    derniere_capture_pixels   = None
    derniere_pos_souris       = None
    derniere_activite_time    = datetime.now()
    alerte_inactivite_envoyee = False

    ajouter_log("="*45, "success")
    ajouter_log("▶️ SURVEILLANCE REPRISE", "success")
    ajouter_log(f"   Employé : {config.get('employeNom')}", "success")
    ajouter_log("="*45, "success")

    update_status(f"▶️ Actif — {config.get('employeNom')}", "#22c55e")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "connecte"  : True,
        "installe"  : True,
        "actif"     : True,
        "journeeId" : current_journee_id,
        "en_pause"  : False,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

    prendre_screenshot(raison="retour_pause")
    verifier_souris()

    threading.Thread(target=loop_screenshot, daemon=True).start()
    threading.Thread(target=loop_souris, daemon=True).start()

# ─────────────────────────────────────────────────────────────
#   BOUCLES
# ─────────────────────────────────────────────────────────────
def loop_screenshot():
    while not stop_event.wait(timeout=SCREENSHOT_INTERVAL):
        if not agent_actif:
            break
        prendre_screenshot(raison="auto")
    ajouter_log("📸 Thread screenshot arrêté", "info")

def loop_souris():
    while not stop_event.wait(timeout=MOUSE_INTERVAL):
        if not agent_actif:
            break
        verifier_souris()
    ajouter_log("🖱️ Thread souris arrêté", "info")

# ─────────────────────────────────────────────────────────────
#   SCREENSHOT
# ─────────────────────────────────────────────────────────────
def calculer_similarite(pixels1, pixels2):
    if len(pixels1) != len(pixels2):
        return 0.0
    total = len(pixels1)
    similaires = sum(
        1 for p1, p2 in zip(pixels1, pixels2)
        if (abs(int(p1[0])-int(p2[0])) +
            abs(int(p1[1])-int(p2[1])) +
            abs(int(p1[2])-int(p2[2]))) < 30
    )
    return round((similaires / total) * 100, 2)

def redimensionner(img, taille=(200, 150)):
    return img.resize(taille, Image.LANCZOS).convert("RGB")

def prendre_screenshot(raison="auto"):
    global derniere_capture_pixels, derniere_activite_time
    try:
        now            = datetime.now()
        ajouter_log(f"📸 Capture [{raison}] — {now.strftime('%H:%M:%S')}", "capture")
        screenshot     = pyautogui.screenshot()
        img_small      = redimensionner(screenshot)
        pixels_actuels = list(img_small.getdata())

        taux_similarite   = 0.0
        alerte_similarite = False

        if derniere_capture_pixels is not None:
            taux_similarite   = calculer_similarite(derniere_capture_pixels, pixels_actuels)
            alerte_similarite = taux_similarite >= SIMILARITE_SEUIL
            if alerte_similarite:
                ajouter_log(f"   → Similarité : {taux_similarite}% ⚠️ ALERTE", "alerte")
            else:
                derniere_activite_time = now
                ajouter_log(f"   → Similarité : {taux_similarite}% ✅", "success")
        else:
            ajouter_log("   → Première capture", "info")
            derniere_activite_time = now

        derniere_capture_pixels = pixels_actuels

        payload = {
            "journee"         : current_journee_id,
            "tauxSimilarite"  : taux_similarite,
            "alerteSimilarite": alerte_similarite,
            "raison"          : raison,
            "dateCapture"     : now.isoformat()
        }

        res = requests.post(f"{STRAPI_URL}/api/captures", json={"data": payload}, timeout=10)
        if res.status_code in [200, 201]:
            capture_id = res.json().get("data", {}).get("id")
            ajouter_log(f"   ✅ Strapi OK — ID: {capture_id}", "success")
        else:
            ajouter_log(f"   ❌ Erreur Strapi : {res.status_code}", "error")

        sio.emit("capture_prise", {
            "employeId"       : config.get("employeId"),
            "employeNom"      : config.get("employeNom"),
            "tauxSimilarite"  : taux_similarite,
            "alerteSimilarite": alerte_similarite,
            "raison"          : raison,
            "dateCapture"     : now.isoformat(),
            "heure"           : now.strftime("%H:%M:%S"),
            "date"            : now.strftime("%d/%m/%Y")
        })

        if alerte_similarite:
            creer_alerte("similarite_elevee",
                         f"Écran potentiellement inactif — similarité : {taux_similarite}%",
                         taux_similarite)

    except requests.exceptions.ConnectionError:
        ajouter_log("   ❌ Strapi inaccessible", "error")
    except Exception as e:
        ajouter_log(f"   ❌ Erreur capture : {e}", "error")

# ─────────────────────────────────────────────────────────────
#   SOURIS
# ─────────────────────────────────────────────────────────────
def verifier_souris():
    global derniere_pos_souris, derniere_activite_time, alerte_inactivite_envoyee
    try:
        x, y = pyautogui.position()
        now  = datetime.now()

        if derniere_pos_souris is None or (x, y) != derniere_pos_souris:
            if derniere_pos_souris is not None:
                ajouter_log(f"🖱️ Souris bougée → ({x}, {y})", "info")
            derniere_pos_souris       = (x, y)
            derniere_activite_time    = now
            alerte_inactivite_envoyee = False
            envoyer_souris(x, y, inactive=False, duree=0)
        else:
            if derniere_activite_time is None:
                derniere_activite_time = now
                return
            duree_sec = (now - derniere_activite_time).total_seconds()
            duree_min = duree_sec / 60
            ajouter_log(f"🖱️ Immobile — {duree_sec:.0f}s ({duree_min:.1f}min)", "info")
            if duree_min >= INACTIVITE_SEUIL and not alerte_inactivite_envoyee:
                ajouter_log(f"⚠️ INACTIVITÉ : {duree_min:.1f} min", "alerte")
                alerte_inactivite_envoyee = True
                envoyer_souris(x, y, inactive=True, duree=int(duree_min))
                creer_alerte("inactivite_souris",
                             f"Souris immobile depuis {duree_min:.1f} minutes",
                             round(duree_min, 1))
    except Exception as e:
        ajouter_log(f"❌ Erreur souris : {e}", "error")

def envoyer_souris(x, y, inactive, duree):
    try:
        payload = {
            "journee"        : current_journee_id,
            "positionX"      : x,
            "positionY"      : y,
            "inactive"       : inactive,
            "dureeInactivite": duree,
            "timestamp"      : datetime.now().isoformat()
        }
        res = requests.post(f"{STRAPI_URL}/api/souris-activities", json={"data": payload}, timeout=10)
        if res.status_code in [200, 201]:
            ajouter_log(f"   ✅ Strapi OK — ID: {res.json().get('data',{}).get('id')}", "success")
        else:
            ajouter_log(f"   ❌ Erreur Strapi : {res.status_code}", "error")

        sio.emit("activite_souris", {
            "employeId" : config.get("employeId"),
            "employeNom": config.get("employeNom"),
            "positionX" : x, "positionY": y,
            "inactive"  : inactive, "dureeInactivite": duree,
            "timestamp" : datetime.now().isoformat()
        })
    except Exception:
        pass

# ─────────────────────────────────────────────────────────────
#   ALERTES
# ─────────────────────────────────────────────────────────────
def creer_alerte(type_alerte, message, valeur):
    try:
        now = datetime.now()
        payload = {
            "journee"  : current_journee_id,
            "type"     : type_alerte,
            "message"  : message,
            "valeur"   : valeur,
            "Lu"       : False,
            "timestamp": now.isoformat()
        }
        res = requests.post(f"{STRAPI_URL}/api/alertes", json={"data": payload}, timeout=10)
        if res.status_code in [200, 201]:
            ajouter_log(f"   ✅ Alerte OK — ID: {res.json().get('data',{}).get('id')}", "success")
        else:
            ajouter_log(f"   ❌ Erreur Alerte : {res.status_code}", "error")

        sio.emit("nouvelle_alerte", {
            "employeId" : config.get("employeId"),
            "employeNom": config.get("employeNom"),
            "type"      : type_alerte,
            "message"   : message,
            "valeur"    : valeur,
            "heure"     : now.strftime("%H:%M:%S"),
            "date"      : now.strftime("%d/%m/%Y")
        })
    except Exception as e:
        ajouter_log(f"   ❌ Erreur alerte : {e}", "error")

# ─────────────────────────────────────────────────────────────
#   CONNEXION SOCKET
# ─────────────────────────────────────────────────────────────
def connecter_socket():
    delay = 5
    while True:
        try:
            ajouter_log(f"🔌 Connexion socket → {SOCKET_URL}", "info")
            sio.connect(SOCKET_URL, transports=["websocket", "polling"])
            delay = 5
            break
        except Exception as e:
            ajouter_log(f"⚠️ Échec socket : {e} — retry dans {delay}s", "warning")
            time.sleep(delay)
            delay = min(delay * 2, 60)

# ─────────────────────────────────────────────────────────────
#   MAIN
# ─────────────────────────────────────────────────────────────
def main():
    creer_interface()
    threading.Thread(target=connecter_socket, daemon=True).start()
    try:
        root.mainloop()
    except KeyboardInterrupt:
        ajouter_log("🛑 Arrêt manuel", "warning")

if __name__ == "__main__":
    main()
