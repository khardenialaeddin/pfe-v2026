# ============================================================
#   IOWatch Agent v3.0 — Interface graphique avec logs
#   Fix complet : pause/reprend + journée active + int/str ID
# ============================================================

import time
import threading
import requests
import pyautogui
import socketio
import json
import os
import sys
import tkinter as tk
from tkinter import scrolledtext
from datetime import datetime, timezone
from PIL import Image

# ─────────────────────────────────────────────────────────────
#   CONFIGURATION SERVEUR
# ─────────────────────────────────────────────────────────────
STRAPI_URL  = "http://localhost:1337"
SOCKET_URL  = "http://localhost:1337"
STRAPI_TOKEN = os.getenv("STRAPI_TOKEN", "").strip()

# ─────────────────────────────────────────────────────────────
#   SEUILS — MODE TEST
# ─────────────────────────────────────────────────────────────
SCREENSHOT_INTERVAL = 15
MOUSE_INTERVAL      = 15
INACTIVITE_SEUIL    = 1
SIMILARITE_SEUIL    = 98

# ─────────────────────────────────────────────────────────────
#   ÉTAT GLOBAL
# ─────────────────────────────────────────────────────────────
config                    = {}
agent_actif               = False
en_pause                  = False
current_journee_id        = None
derniere_capture_pixels   = None
derniere_pos_souris       = None
derniere_activite_time    = None
alerte_inactivite_envoyee = False
stop_event                = threading.Event()
state_lock                = threading.Lock()

# ─────────────────────────────────────────────────────────────
#   INTERFACE GRAPHIQUE
# ─────────────────────────────────────────────────────────────
root        = None
log_widget  = None
status_var  = None
employe_var = None

def creer_interface():
    global root, log_widget, status_var, employe_var

    root = tk.Tk()
    root.title("🛡️ IOWatch Agent v3.0")
    root.geometry("700x520")
    root.configure(bg="#0f172a")
    root.resizable(True, True)

    root.update_idletasks()
    x = (root.winfo_screenwidth()  // 2) - 350
    y = (root.winfo_screenheight() // 2) - 260
    root.geometry(f"700x520+{x}+{y}")

    # ── Header ─────────────────────────────────────────────
    frame_header = tk.Frame(root, bg="#0f172a", pady=12)
    frame_header.pack(fill="x", padx=20)

    tk.Label(
        frame_header, text="🛡️  IOWatch Agent v3.0",
        font=("Segoe UI", 16, "bold"),
        fg="white", bg="#0f172a"
    ).pack(side="left")

    status_var = tk.StringVar(value="⏳ Connexion...")
    tk.Label(
        frame_header,
        textvariable=status_var,
        font=("Segoe UI", 9),
        fg="#f59e0b", bg="#0f172a"
    ).pack(side="right", padx=10)

    # ── Info employé ────────────────────────────────────────
    frame_info = tk.Frame(root, bg="#1e293b", pady=8, padx=16)
    frame_info.pack(fill="x", padx=20, pady=(0, 8))

    tk.Label(
        frame_info, text="Employé :",
        font=("Segoe UI", 9, "bold"),
        fg="#94a3b8", bg="#1e293b"
    ).pack(side="left")

    employe_var = tk.StringVar(value="Non connecté")
    tk.Label(
        frame_info,
        textvariable=employe_var,
        font=("Segoe UI", 9),
        fg="white", bg="#1e293b"
    ).pack(side="left", padx=8)

    # ── Zone logs ───────────────────────────────────────────
    frame_logs = tk.Frame(root, bg="#0f172a")
    frame_logs.pack(fill="both", expand=True, padx=20, pady=(0, 8))

    tk.Label(
        frame_logs, text="📋 Logs en temps réel",
        font=("Segoe UI", 9, "bold"),
        fg="#64748b", bg="#0f172a"
    ).pack(anchor="w", pady=(0, 4))

    log_widget = scrolledtext.ScrolledText(
        frame_logs,
        font=("Consolas", 9),
        bg="#1e293b", fg="#e2e8f0",
        relief="flat", wrap=tk.WORD,
        state="disabled", cursor="arrow"
    )
    log_widget.pack(fill="both", expand=True)

    log_widget.tag_config("info",    foreground="#94a3b8")
    log_widget.tag_config("success", foreground="#22c55e")
    log_widget.tag_config("warning", foreground="#f59e0b")
    log_widget.tag_config("error",   foreground="#ef4444")
    log_widget.tag_config("capture", foreground="#3b82f6")
    log_widget.tag_config("alerte",  foreground="#f97316")
    log_widget.tag_config("pause",   foreground="#a855f7")

    # ── Footer ──────────────────────────────────────────────
    frame_footer = tk.Frame(root, bg="#0f172a", pady=8)
    frame_footer.pack(fill="x", padx=20)

    tk.Label(
        frame_footer,
        text=f"Strapi: {STRAPI_URL}  |  Screenshot: {SCREENSHOT_INTERVAL}s  |  Souris: {MOUSE_INTERVAL}s  |  Inactivité: {INACTIVITE_SEUIL}min",
        font=("Segoe UI", 8),
        fg="#475569", bg="#0f172a"
    ).pack(side="left")

    tk.Button(
        frame_footer, text="🗑️ Vider",
        font=("Segoe UI", 8),
        fg="#94a3b8", bg="#1e293b",
        relief="flat", cursor="hand2",
        command=vider_logs
    ).pack(side="right")

    # ✅ Fermer = minimiser (pas quitter)
    root.protocol("WM_DELETE_WINDOW", lambda: root.iconify())

    ajouter_log("="*50, "info")
    ajouter_log("🛡️  IOWatch Agent v3.0 démarré", "success")
    ajouter_log(f"   Strapi     : {STRAPI_URL}", "info")
    ajouter_log(f"   Screenshot : toutes les {SCREENSHOT_INTERVAL}s", "info")
    ajouter_log(f"   Souris     : toutes les {MOUSE_INTERVAL}s", "info")
    ajouter_log(f"   Inactivité : {INACTIVITE_SEUIL} min", "info")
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
#   ✅ HELPER — comparer IDs de façon sécurisée (int vs str)
# ─────────────────────────────────────────────────────────────
def ids_egaux(id1, id2):
    """Compare deux IDs même s'ils sont de types différents (int/str)"""
    try:
        return int(id1) == int(id2)
    except (TypeError, ValueError):
        return False

def iso_utc(dt):
    """Convertit une date locale en ISO UTC compatible Strapi."""
    return dt.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")

def get_strapi_headers():
    headers = {}
    if STRAPI_TOKEN:
        headers["Authorization"] = f"Bearer {STRAPI_TOKEN}"
    return headers

# ─────────────────────────────────────────────────────────────
#   VÉRIFIER JOURNÉE ACTIVE AU DÉMARRAGE
# ─────────────────────────────────────────────────────────────
def verifier_journee_active():
    while True:
        try:
            ajouter_log("🔍 Vérification journée active...", "info")

            now_local = datetime.now().astimezone()
            debut = iso_utc(now_local.replace(hour=0, minute=0, second=0, microsecond=0))
            fin   = iso_utc(now_local.replace(hour=23, minute=59, second=59, microsecond=999000))

            res = requests.get(
            f"{STRAPI_URL}/api/journees"
            f"?filters[dateDebut][$gte]={debut}"
            f"&filters[dateDebut][$lte]={fin}"
            f"&filters[dateFin][$null]=true"
            f"&populate=employe"
            f"&pagination[limit]=1",
            headers=get_strapi_headers(),
            timeout=10
        )

            if res.status_code != 200:
                ajouter_log(f"⚠️ Impossible de vérifier : {res.status_code}", "warning")
                update_status("⏳ En attente du pointage...", "#f59e0b")
                return

            response_json = res.json()
            data = response_json.get("data", [])

            if not data:
                ajouter_log("ℹ️ Aucune journée active — en attente du pointage", "info")
                update_status("⏳ En attente du pointage...", "#f59e0b")
                return

            journee    = data[0]
            journee_id = journee.get("id")
            employe_raw = journee.get("employe")

            emp_id  = None
            emp_nom = "Inconnu"

            if isinstance(employe_raw, dict):
                emp_id  = employe_raw.get("id")
                emp_nom = employe_raw.get("nomComplet", "Inconnu")

            if not emp_id or not journee_id:
                ajouter_log("⚠️ Journée trouvée mais données incomplètes", "warning")
                ajouter_log(f"   → employe_raw = {employe_raw}", "warning")
                update_status("⏳ En attente du pointage...", "#f59e0b")
                return

            with state_lock:
                if agent_actif or en_pause:
                    ajouter_log("ℹ️ Journée active détectée mais agent déjà occupé", "info")
                    return

            ajouter_log(f"✅ Journée active — {emp_nom} (ID: {emp_id})", "success")
            ajouter_log(f"   → Journée ID : {journee_id}", "info")
            ajouter_log("▶️ Démarrage automatique...", "success")

            threading.Thread(
                target=charger_employe_et_demarrer,
                args=(emp_id, journee_id),
                daemon=True
            ).start()
            return

        except requests.exceptions.ConnectionError:
            ajouter_log("❌ Strapi inaccessible — retry 10s", "error")
            time.sleep(10)
        except Exception as e:
            ajouter_log(f"❌ Erreur vérification journée : {e}", "error")
            update_status("⏳ En attente du pointage...", "#f59e0b")
        return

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
    update_status("🔌 Connecté — En attente du pointage", "#f59e0b")
    sio.emit("agent_pret", {
        "message": "Agent connecté",
        "heure"  : datetime.now().strftime("%H:%M:%S")
    })
    # ✅ Vérifier journée active dès connexion
    threading.Thread(target=verifier_journee_active, daemon=True).start()

@sio.event
def disconnect():
    ajouter_log("⚠️ Socket déconnecté — reconnexion...", "warning")
    update_status("⚠️ Déconnecté", "#ef4444")

# ── Capture manuelle admin ─────────────────────────────────
@sio.on("demande_capture")
def on_demande_capture(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        return
    if not agent_actif:
        ajouter_log("⚠️ Capture ignorée — agent inactif", "warning")
        sio.emit("capture_refusee", {
            "employeId": config.get("employeId"),
            "raison"   : "Agent inactif"
        })
        return
    ajouter_log("📸 Capture manuelle demandée par admin", "capture")
    threading.Thread(
        target=prendre_screenshot,
        args=("admin_request",),
        daemon=True
    ).start()

# ── Pointage arrivée ───────────────────────────────────────
@sio.on("demarrer_agent")
def on_demarrer(data):
    emp_id  = data.get("employeId")  if isinstance(data, dict) else None
    j_id    = data.get("journeeId")  if isinstance(data, dict) else None

    if not emp_id or not j_id:
        ajouter_log("⚠️ Signal reçu mais IDs manquants", "warning")
        return

    # ✅ Afficher l'interface au premier plan
    if root:
        root.after(0, lambda: (root.deiconify(), root.lift()))

    with state_lock:
        if agent_actif or en_pause:
            if ids_egaux(config.get("employeId"), emp_id):
                ajouter_log("⚠️ Surveillance déjà active pour cet employé", "warning")
            else:
                ajouter_log("⚠️ Démarrage ignoré — une autre session est déjà en cours", "warning")
            return

    ajouter_log(f"▶️ Signal DÉMARRAGE reçu — emp: {emp_id} journée: {j_id}", "success")
    threading.Thread(
        target=charger_employe_et_demarrer,
        args=(emp_id, j_id),
        daemon=True
    ).start()

# ── Pointage sortie ────────────────────────────────────────
@sio.on("arreter_agent")
def on_arreter(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        ajouter_log(f"⚠️ arreter ignoré — ID reçu: {emp_id} ≠ config: {config.get('employeId')}", "warning")
        return
    ajouter_log("⏹️ Signal ARRÊT reçu", "warning")
    threading.Thread(target=arreter_surveillance, daemon=True).start()

# ── Pause début ────────────────────────────────────────────
@sio.on("pause_debut")
def on_pause_debut(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    ajouter_log(f"☕ pause_debut reçu — emp_id: {emp_id} | config: {config.get('employeId')}", "info")

    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        ajouter_log(f"⚠️ pause_debut ignoré — ID différent", "warning")
        return

    if not agent_actif:
        ajouter_log("⚠️ pause_debut ignoré — agent déjà inactif", "warning")
        return

    ajouter_log("☕ Pause début — suspension surveillance", "pause")
    threading.Thread(target=suspendre_surveillance, daemon=True).start()

# ── Pause fin ──────────────────────────────────────────────
@sio.on("pause_fin")
def on_pause_fin(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    ajouter_log(f"▶️ pause_fin reçu — emp_id: {emp_id} | config: {config.get('employeId')}", "info")

    if emp_id and not ids_egaux(emp_id, config.get("employeId")):
        ajouter_log(f"⚠️ pause_fin ignoré — ID différent", "warning")
        return

    if not en_pause:
        ajouter_log("⚠️ pause_fin ignoré — pas en pause", "warning")
        return

    ajouter_log("▶️ Pause fin — reprise surveillance", "success")
    threading.Thread(target=reprendre_surveillance, daemon=True).start()

# ─────────────────────────────────────────────────────────────
#   CHARGER EMPLOYÉ
# ─────────────────────────────────────────────────────────────
def charger_employe_et_demarrer(emp_id, journee_id):
    global config, current_journee_id

    try:
        ajouter_log(f"🔍 Chargement employé ID: {emp_id}...", "info")

        with state_lock:
            if agent_actif or en_pause:
                if ids_egaux(config.get("employeId"), emp_id):
                    ajouter_log("ℹ️ Chargement ignoré — employé déjà surveillé", "info")
                else:
                    ajouter_log("⚠️ Chargement ignoré — session active pour un autre employé", "warning")
                return

        res = requests.get(
            f"{STRAPI_URL}/api/employes?filters[id][$eq]={emp_id}&populate=compte",
            headers=get_strapi_headers(),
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
        nouveau_config = {
            "employeId"  : employe.get("id"),
            "documentId" : employe.get("documentId"),
            "employeNom" : employe.get("nomComplet"),
        }

        with state_lock:
            if agent_actif or en_pause:
                ajouter_log("⚠️ Démarrage annulé — l'état a changé pendant le chargement", "warning")
                return
            config = nouveau_config
            current_journee_id = journee_id

        ajouter_log(f"✅ Employé : {config['employeNom']} (ID: {config['employeId']})", "success")
        ajouter_log(f"   → Journée ID : {current_journee_id}", "info")
        update_employe(f"{config['employeNom']} (ID: {config['employeId']})")
        demarrer_surveillance()

    except requests.exceptions.ConnectionError:
        ajouter_log("❌ Strapi inaccessible", "error")
    except Exception as e:
        ajouter_log(f"❌ Erreur chargement : {e}", "error")

# ─────────────────────────────────────────────────────────────
#   SURVEILLANCE — DÉMARRER
# ─────────────────────────────────────────────────────────────
def demarrer_surveillance():
    global agent_actif, stop_event, en_pause
    global derniere_capture_pixels, derniere_pos_souris
    global derniere_activite_time, alerte_inactivite_envoyee

    with state_lock:
        if agent_actif:
            ajouter_log("⚠️ Surveillance déjà active", "warning")
            return

        agent_actif               = True
        en_pause                  = False
        stop_event                = threading.Event()
        derniere_capture_pixels   = None
        derniere_pos_souris       = None
        derniere_activite_time    = datetime.now()
        alerte_inactivite_envoyee = False

    ajouter_log("="*45, "success")
    ajouter_log("▶️  SURVEILLANCE DÉMARRÉE", "success")
    ajouter_log(f"   Employé    : {config.get('employeNom')}", "success")
    ajouter_log(f"   Screenshot : toutes les {SCREENSHOT_INTERVAL}s", "success")
    ajouter_log(f"   Souris     : toutes les {MOUSE_INTERVAL}s", "success")
    ajouter_log("="*45, "success")

    update_status(f"▶️ Actif — {config.get('employeNom')}", "#22c55e")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "actif"     : True,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

    prendre_screenshot(raison="pointage_arrivee")
    verifier_souris()

    threading.Thread(target=loop_screenshot, daemon=True).start()
    threading.Thread(target=loop_souris, daemon=True).start()

# ─────────────────────────────────────────────────────────────
#   SURVEILLANCE — ARRÊTER (pointage sortie)
# ─────────────────────────────────────────────────────────────
def arreter_surveillance():
    global agent_actif, config, en_pause, current_journee_id

    with state_lock:
        if not agent_actif and not en_pause:
            ajouter_log("⚠️ Surveillance déjà inactive", "warning")
            return

        agent_actif        = False
        en_pause           = False
        current_journee_id = None
        stop_event.set()

    ajouter_log("="*45, "warning")
    ajouter_log("⏹️  SURVEILLANCE ARRÊTÉE", "warning")
    ajouter_log(f"   Employé : {config.get('employeNom')}", "warning")
    ajouter_log("⏳ En attente du prochain pointage...", "warning")
    ajouter_log("="*45, "warning")

    update_status("⏳ En attente du pointage...", "#f59e0b")
    update_employe("Non connecté")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "actif"     : False,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

    with state_lock:
        config = {}

# ─────────────────────────────────────────────────────────────
#   SURVEILLANCE — SUSPENDRE (pause employé)
# ─────────────────────────────────────────────────────────────
def suspendre_surveillance():
    global agent_actif, en_pause

    with state_lock:
        if not agent_actif:
            ajouter_log("⚠️ Impossible de suspendre — agent déjà inactif", "warning")
            return

        agent_actif = False
        en_pause    = True
        stop_event.set()

    ajouter_log("="*45, "pause")
    ajouter_log("☕ SURVEILLANCE SUSPENDUE — Pause en cours", "pause")
    ajouter_log(f"   Employé : {config.get('employeNom')}", "pause")
    ajouter_log("="*45, "pause")

    update_status(f"☕ Pause — {config.get('employeNom')}", "#a855f7")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "actif"     : False,
        "raison"    : "pause",
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

# ─────────────────────────────────────────────────────────────
#   SURVEILLANCE — REPRENDRE (retour de pause)
# ─────────────────────────────────────────────────────────────
def reprendre_surveillance():
    global agent_actif, stop_event, en_pause
    global derniere_capture_pixels, derniere_pos_souris
    global derniere_activite_time, alerte_inactivite_envoyee

    with state_lock:
        if agent_actif:
            ajouter_log("⚠️ Agent déjà actif", "warning")
            return

        if not en_pause:
            ajouter_log("⚠️ Pas en pause — reprise ignorée", "warning")
            return

        agent_actif               = True
        en_pause                  = False
        stop_event                = threading.Event()
        derniere_capture_pixels   = None
        derniere_pos_souris       = None
        derniere_activite_time    = datetime.now()
        alerte_inactivite_envoyee = False

    ajouter_log("="*45, "success")
    ajouter_log("▶️ SURVEILLANCE REPRISE — Retour de pause", "success")
    ajouter_log(f"   Employé : {config.get('employeNom')}", "success")
    ajouter_log("="*45, "success")

    update_status(f"▶️ Actif — {config.get('employeNom')}", "#22c55e")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "actif"     : True,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

    prendre_screenshot(raison="retour_pause")
    verifier_souris()

    threading.Thread(target=loop_screenshot, daemon=True).start()
    threading.Thread(target=loop_souris, daemon=True).start()

# ─────────────────────────────────────────────────────────────
#   BOUCLES THREADS
# ─────────────────────────────────────────────────────────────
def loop_screenshot():
    while not stop_event.wait(timeout=SCREENSHOT_INTERVAL):
        if not agent_actif:
            break
        prendre_screenshot(raison="auto_test")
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
    global derniere_capture_pixels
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
                ajouter_log(f"   → Similarité : {taux_similarite}% ✅", "success")
        else:
            ajouter_log("   → Première capture", "info")

        derniere_capture_pixels = pixels_actuels

        payload = {
            "journee" : current_journee_id,
            "tauxSimilarite"  : taux_similarite,
            "alerteSimilarite": alerte_similarite,
            "raison"          : raison,
            "dateCapture"     : now.isoformat()
        }


        res = requests.post(
            f"{STRAPI_URL}/api/captures",
            headers=get_strapi_headers(),
            json={"data": payload},
            timeout=10
        )

        if res.status_code in [200, 201]:
            capture_id = res.json().get("data", {}).get("id")
            ajouter_log(f"   ✅ Strapi OK — ID: {capture_id}", "success")
        else:
            ajouter_log(f"   ❌ Erreur Strapi : {res.status_code} — {res.text[:100]}", "error")

        sio.emit("capture_prise", {
            "employeId"       : config.get("employeId"),
            "employeNom"      : config.get("employeNom"),
            "tauxSimilarite"  : taux_similarite,
            "alerteSimilarite": alerte_similarite,
            "raison"          : raison,
            "heure"           : now.strftime("%H:%M:%S"),
            "date"            : now.strftime("%d/%m/%Y")
        })

        if alerte_similarite:
            creer_alerte(
                "similarite_elevee",
                f"Écran potentiellement inactif — similarité : {taux_similarite}%",
                taux_similarite
            )

    except requests.exceptions.ConnectionError:
        ajouter_log("   ❌ Strapi inaccessible", "error")
    except Exception as e:
        ajouter_log(f"   ❌ Erreur capture : {e}", "error")

# ─────────────────────────────────────────────────────────────
#   SOURIS
# ─────────────────────────────────────────────────────────────
def verifier_souris():
    global derniere_pos_souris, derniere_activite_time
    global alerte_inactivite_envoyee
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
                creer_alerte(
                    "inactivite_souris",
                    f"Souris immobile depuis {duree_min:.1f} minutes",
                    round(duree_min, 1)
                )
    except Exception as e:
        ajouter_log(f"❌ Erreur souris : {e}", "error")

def envoyer_souris(x, y, inactive, duree):
    try:
        now = datetime.now()
        sw, sh = pyautogui.size()
        x_pct  = round((x / sw) * 100)
        y_pct  = round((y / sh) * 100)

        payload = {
            "positionX"      : x,
            "positionY"      : y,
            "inactive"       : inactive,
            "dureeInactivite": duree,
            "timestamp"      : now.isoformat()
        }

        if current_journee_id:
            payload["journee"] = current_journee_id

        sauvegarde_ok = False
        activite_id = None
        res = requests.post(
            f"{STRAPI_URL}/api/souris-activities",
            headers=get_strapi_headers(),
            json={"data": payload},
            timeout=10
        )

        if res.status_code in [200, 201]:
            sauvegarde_ok = True
            activite_id = res.json().get("data", {}).get("id")
            ajouter_log(f"✅ Activité souris enregistrée — ID: {activite_id}", "success")
        else:
            ajouter_log(f"❌ Erreur souris Strapi : {res.status_code} — {res.text[:150]}", "error")

        sio.emit("activite_souris", {
            "employeId" : config.get("employeId"),
            "employeNom": config.get("employeNom"),
            "x": x, "y": y,
            "x_pct": x_pct, "y_pct": y_pct,
            "inactive": inactive, "duree": duree,
            "heure": now.strftime("%H:%M:%S"),
            "sauvegardeOk": sauvegarde_ok,
            "activiteId": activite_id
        })

    except Exception as e:
        ajouter_log(f"❌ Erreur envoi souris : {e}", "error")

# ─────────────────────────────────────────────────────────────
#   ALERTES
# ─────────────────────────────────────────────────────────────
def creer_alerte(type_alerte, message, valeur):
    try:
        now = datetime.now()
        payload = {
            "type"     : type_alerte,
            "message"  : message,
            "valeur"   : valeur,
            "Lu"       : False,
            "timestamp": now.isoformat()
        }

        if current_journee_id:
            payload["journee"] = current_journee_id

        sauvegarde_ok = False
        alerte_id = None
        res = requests.post(
            f"{STRAPI_URL}/api/alertes",
            headers=get_strapi_headers(),
            json={"data": payload},
            timeout=10
        )

        if res.status_code in [200, 201]:
            sauvegarde_ok = True
            alerte_id = res.json().get("data", {}).get("id")
            ajouter_log(f"🚨 Alerte enregistrée — ID: {alerte_id} | [{type_alerte}] {message}", "alerte")
        else:
            ajouter_log(f"❌ Erreur alerte Strapi : {res.status_code} — {res.text[:150]}", "error")

        sio.emit("nouvelle_alerte", {
            "employeId" : config.get("employeId"),
            "employeNom": config.get("employeNom"),
            "type"      : type_alerte,
            "message"   : message,
            "valeur"    : valeur,
            "heure"     : now.strftime("%H:%M:%S"),
            "date"      : now.strftime("%d/%m/%Y"),
            "sauvegardeOk": sauvegarde_ok,
            "alerteId": alerte_id
        })

        if not sauvegarde_ok:
            ajouter_log(f"🚨 Alerte temps réel envoyée sans sauvegarde base | [{type_alerte}] {message}", "warning")
    except Exception as e:
        ajouter_log(f"❌ Erreur alerte : {e}", "error")

# ─────────────────────────────────────────────────────────────
#   CONNEXION SOCKET
# ─────────────────────────────────────────────────────────────
def connecter_socket():
    while True:
        try:
            ajouter_log(f"🔌 Connexion → {SOCKET_URL}", "info")
            sio.connect(SOCKET_URL, transports=["websocket", "polling"])
            break
        except Exception as e:
            ajouter_log(f"⚠️ Échec : {e} — retry 10s", "warning")
            time.sleep(10)

# ─────────────────────────────────────────────────────────────
#   MAIN
# ─────────────────────────────────────────────────────────────
def main():
    creer_interface()
    threading.Thread(target=connecter_socket, daemon=True).start()
    root.mainloop()

if __name__ == "__main__":
    main()
