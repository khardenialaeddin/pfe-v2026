# ============================================================
#   IOWatch Agent v2.0
#   Login automatique + Surveillance screenshot + souris
#   Activé au pointage arrivée / Désactivé au pointage sortie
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
from datetime import datetime
from PIL import Image

# ─────────────────────────────────────────────────────────────
#   CONFIGURATION SERVEUR
#   ⚠️ Modifier ces URLs selon votre serveur
# ─────────────────────────────────────────────────────────────
STRAPI_URL  = "http://localhost:1337"
SOCKET_URL  = "http://localhost:3001"
CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "agent_config.json")

# ─────────────────────────────────────────────────────────────
#   SEUILS DE SURVEILLANCE
# ─────────────────────────────────────────────────────────────
SCREENSHOT_INTERVAL = 20 * 60  # 20 minutes en secondes
MOUSE_INTERVAL      = 60       # vérifier souris chaque minute
INACTIVITE_SEUIL    = 10       # alerte après 10 min sans bouger
SIMILARITE_SEUIL    = 95       # alerte si captures >= 95% similaires

# ─────────────────────────────────────────────────────────────
#   ÉTAT GLOBAL
# ─────────────────────────────────────────────────────────────
config                    = {}
agent_actif               = False
derniere_capture_pixels   = None
derniere_pos_souris       = None
derniere_activite_time    = None
alerte_inactivite_envoyee = False
stop_event                = threading.Event()
thread_screenshot         = None
thread_souris             = None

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
    print(f"🔌 Socket connecté — {config.get('employeNom', 'Inconnu')}")
    sio.emit("agent_connecte", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "actif"     : agent_actif,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

@sio.event
def disconnect():
    print("⚠️ Socket déconnecté — reconnexion en cours...")

@sio.on("demande_capture")
def on_demande_capture(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id and emp_id != config.get("employeId"):
        return
    if not agent_actif:
        print("⚠️ Capture ignorée — agent inactif")
        sio.emit("capture_refusee", {
            "employeId": config.get("employeId"),
            "raison"   : "Agent inactif — employé non pointé"
        })
        return
    print("📸 Capture manuelle demandée par admin")
    threading.Thread(target=prendre_screenshot, args=("admin_request",), daemon=True).start()

@sio.on("demarrer_agent")
def on_demarrer(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id != config.get("employeId"):
        return
    print("▶️ Signal DÉMARRAGE reçu")
    threading.Thread(target=demarrer_surveillance, daemon=True).start()

@sio.on("arreter_agent")
def on_arreter(data):
    emp_id = data.get("employeId") if isinstance(data, dict) else None
    if emp_id != config.get("employeId"):
        return
    print("⏹️ Signal ARRÊT reçu")
    threading.Thread(target=arreter_surveillance, daemon=True).start()

# ─────────────────────────────────────────────────────────────
#   FENÊTRE DE LOGIN (tkinter)
# ─────────────────────────────────────────────────────────────
def afficher_login():
    result = {"success": False}

    def tenter_login():
        email    = entry_email.get().strip()
        password = entry_password.get().strip()

        if not email or not password:
            label_erreur.config(text="⚠️ Veuillez remplir tous les champs", fg="#ef4444")
            return

        btn_login.config(state="disabled", text="Connexion en cours...")
        label_erreur.config(text="")
        root.update()

        try:
            # 1. Authentifier via Strapi
            res = requests.post(
                f"{STRAPI_URL}/api/auth/local",
                json={"identifier": email, "password": password},
                timeout=10
            )

            if res.status_code != 200:
                label_erreur.config(text="❌ Email ou mot de passe incorrect", fg="#ef4444")
                btn_login.config(state="normal", text="Se connecter")
                return

            jwt = res.json().get("jwt")

            # 2. Récupérer les infos de l'employé
            emp_res = requests.get(
                f"{STRAPI_URL}/api/employes?filters[compte][email][$eq]={email}&populate=compte",
                headers={"Authorization": f"Bearer {jwt}"},
                timeout=10
            )

            emp_data = emp_res.json().get("data", [])
            if not emp_data:
                label_erreur.config(text="❌ Aucun employé trouvé pour cet email", fg="#ef4444")
                btn_login.config(state="normal", text="Se connecter")
                return

            employe = emp_data[0]

            # 3. Sauvegarder la config
            config_data = {
                "employeId"  : employe["id"],
                "documentId" : employe["documentId"],
                "employeNom" : employe["nomComplet"],
                "email"      : email,
                "jwt"        : jwt,
                "strapiUrl"  : STRAPI_URL,
                "socketUrl"  : SOCKET_URL
            }

            with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
                json.dump(config_data, f, indent=2, ensure_ascii=False)

            print(f"✅ Connecté : {employe['nomComplet']} (ID: {employe['id']})")
            result["success"] = True
            result["config"]  = config_data
            root.destroy()

        except requests.exceptions.ConnectionError:
            label_erreur.config(text="❌ Serveur inaccessible — vérifiez votre connexion", fg="#ef4444")
            btn_login.config(state="normal", text="Se connecter")
        except Exception as e:
            label_erreur.config(text=f"❌ Erreur : {str(e)[:60]}", fg="#ef4444")
            btn_login.config(state="normal", text="Se connecter")

    # ── Fenêtre ────────────────────────────────────────────
    root = tk.Tk()
    root.title("IOWatch — Connexion")
    root.geometry("420x500")
    root.resizable(False, False)
    root.configure(bg="#f8fafc")

    # Centrer
    root.update_idletasks()
    x = (root.winfo_screenwidth()  // 2) - 210
    y = (root.winfo_screenheight() // 2) - 250
    root.geometry(f"420x500+{x}+{y}")

    # ── Header ─────────────────────────────────────────────
    frame_header = tk.Frame(root, bg="#0f172a", height=130)
    frame_header.pack(fill="x")
    frame_header.pack_propagate(False)

    tk.Label(
        frame_header, text="🛡️  IOWatch",
        font=("Segoe UI", 22, "bold"),
        fg="white", bg="#0f172a"
    ).pack(pady=(28, 2))

    tk.Label(
        frame_header, text="Agent de Surveillance",
        font=("Segoe UI", 10),
        fg="#94a3b8", bg="#0f172a"
    ).pack()

    # ── Body ───────────────────────────────────────────────
    frame_body = tk.Frame(root, bg="#f8fafc", padx=40, pady=28)
    frame_body.pack(fill="both", expand=True)

    tk.Label(
        frame_body, text="Connexion à votre compte",
        font=("Segoe UI", 13, "bold"),
        fg="#0f172a", bg="#f8fafc"
    ).pack(anchor="w", pady=(0, 22))

    # Email
    tk.Label(frame_body, text="Email professionnel",
             font=("Segoe UI", 9, "bold"), fg="#475569", bg="#f8fafc").pack(anchor="w")
    entry_email = tk.Entry(
        frame_body, font=("Segoe UI", 11), relief="flat",
        bg="white", fg="#1e293b",
        highlightthickness=1, highlightbackground="#e2e8f0", highlightcolor="#3b82f6"
    )
    entry_email.pack(fill="x", ipady=9, pady=(4, 16))

    # Mot de passe
    tk.Label(frame_body, text="Mot de passe",
             font=("Segoe UI", 9, "bold"), fg="#475569", bg="#f8fafc").pack(anchor="w")
    entry_password = tk.Entry(
        frame_body, show="•", font=("Segoe UI", 11), relief="flat",
        bg="white", fg="#1e293b",
        highlightthickness=1, highlightbackground="#e2e8f0", highlightcolor="#3b82f6"
    )
    entry_password.pack(fill="x", ipady=9, pady=(4, 18))

    # Erreur
    label_erreur = tk.Label(
        frame_body, text="", font=("Segoe UI", 9),
        fg="#ef4444", bg="#f8fafc", wraplength=320
    )
    label_erreur.pack(pady=(0, 10))

    # Bouton
    btn_login = tk.Button(
        frame_body, text="Se connecter",
        font=("Segoe UI", 11, "bold"),
        fg="white", bg="#0f172a", relief="flat",
        cursor="hand2", activebackground="#1e293b", activeforeground="white",
        command=tenter_login
    )
    btn_login.pack(fill="x", ipady=11)

    root.bind('<Return>', lambda e: tenter_login())
    entry_email.focus()

    tk.Label(
        frame_body,
        text="Contactez votre administrateur en cas de problème.",
        font=("Segoe UI", 8), fg="#94a3b8", bg="#f8fafc"
    ).pack(pady=(18, 0))

    root.mainloop()
    return result

# ─────────────────────────────────────────────────────────────
#   CHARGEMENT CONFIG
# ─────────────────────────────────────────────────────────────
def charger_config():
    global config

    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            config = json.load(f)
        print(f"✅ Config chargée : {config.get('employeNom')} (ID: {config.get('employeId')})")
        return True
    else:
        print("ℹ️ Première utilisation — affichage du login")
        result = afficher_login()
        if result["success"]:
            config = result["config"]
            return True
        print("❌ Login annulé")
        return False

# ─────────────────────────────────────────────────────────────
#   SURVEILLANCE
# ─────────────────────────────────────────────────────────────
def demarrer_surveillance():
    global agent_actif, stop_event
    global derniere_capture_pixels, derniere_pos_souris
    global derniere_activite_time, alerte_inactivite_envoyee
    global thread_screenshot, thread_souris

    if agent_actif:
        print("⚠️ Surveillance déjà active")
        return

    agent_actif               = True
    stop_event                = threading.Event()
    derniere_capture_pixels   = None
    derniere_pos_souris       = None
    derniere_activite_time    = datetime.now()
    alerte_inactivite_envoyee = False

    print("\n" + "="*50)
    print("▶️  SURVEILLANCE DÉMARRÉE")
    print(f"   Employé    : {config.get('employeNom')}")
    print(f"   Screenshot : toutes les {SCREENSHOT_INTERVAL//60} min")
    print(f"   Souris     : vérifiée toutes les {MOUSE_INTERVAL}s")
    print("="*50 + "\n")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "actif"     : True,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

    # Première exécution immédiate
    prendre_screenshot(raison="pointage_arrivee")
    verifier_souris()

    # Lancer threads
    thread_screenshot = threading.Thread(target=loop_screenshot, daemon=True)
    thread_souris     = threading.Thread(target=loop_souris,     daemon=True)
    thread_screenshot.start()
    thread_souris.start()

def arreter_surveillance():
    global agent_actif

    if not agent_actif:
        return

    agent_actif = False
    stop_event.set()

    print("\n" + "="*50)
    print("⏹️  SURVEILLANCE ARRÊTÉE")
    print(f"   Employé : {config.get('employeNom')}")
    print("   En attente du prochain pointage...")
    print("="*50 + "\n")

    sio.emit("agent_statut", {
        "employeId" : config.get("employeId"),
        "employeNom": config.get("employeNom"),
        "actif"     : False,
        "heure"     : datetime.now().strftime("%H:%M:%S")
    })

# ─────────────────────────────────────────────────────────────
#   BOUCLES THREADS
# ─────────────────────────────────────────────────────────────
def loop_screenshot():
    while not stop_event.wait(timeout=SCREENSHOT_INTERVAL):
        if not agent_actif:
            break
        prendre_screenshot(raison="auto_20min")
    print("📸 Thread screenshot arrêté")

def loop_souris():
    while not stop_event.wait(timeout=MOUSE_INTERVAL):
        if not agent_actif:
            break
        verifier_souris()
    print("🖱️ Thread souris arrêté")

# ─────────────────────────────────────────────────────────────
#   SCREENSHOT + COMPARAISON
# ─────────────────────────────────────────────────────────────
def calculer_similarite(pixels1, pixels2):
    if len(pixels1) != len(pixels2):
        return 0.0
    total      = len(pixels1)
    similaires = sum(
        1 for p1, p2 in zip(pixels1, pixels2)
        if (abs(int(p1[0]) - int(p2[0])) +
            abs(int(p1[1]) - int(p2[1])) +
            abs(int(p1[2]) - int(p2[2]))) < 30
    )
    return round((similaires / total) * 100, 2)

def redimensionner(img, taille=(200, 150)):
    return img.resize(taille, Image.LANCZOS).convert("RGB")

def prendre_screenshot(raison="auto"):
    global derniere_capture_pixels

    try:
        now = datetime.now()
        print(f"📸 Capture [{raison}] — {now.strftime('%H:%M:%S')}")

        # 1. Screenshot
        screenshot     = pyautogui.screenshot()
        img_small      = redimensionner(screenshot)
        pixels_actuels = list(img_small.getdata())

        # 2. Similarité
        taux_similarite   = 0.0
        alerte_similarite = False

        if derniere_capture_pixels is not None:
            taux_similarite   = calculer_similarite(derniere_capture_pixels, pixels_actuels)
            alerte_similarite = taux_similarite >= SIMILARITE_SEUIL
            statut = "⚠️ ALERTE" if alerte_similarite else "✅ Normal"
            print(f"   → Similarité : {taux_similarite}% {statut}")

        derniere_capture_pixels = pixels_actuels

        # 3. Strapi (SANS image — respect vie privée)
        res = requests.post(
            f"{STRAPI_URL}/api/captures",
            json={"data": {
                "employe"         : config.get("employeId"),
                "tauxSimilarite"  : taux_similarite,
                "alerteSimilarite": alerte_similarite,
                "raison"          : raison,
                "dateCapture"     : now.isoformat()
            }},
            timeout=10
        )

        capture_id = None
        if res.status_code in [200, 201]:
            capture_id = res.json().get("data", {}).get("id")
            print(f"   ✅ Enregistré — ID: {capture_id}")
        else:
            print(f"   ❌ Erreur Strapi : {res.status_code} — {res.text[:100]}")

        # 4. Notifier admin
        sio.emit("capture_prise", {
            "employeId"       : config.get("employeId"),
            "employeNom"      : config.get("employeNom"),
            "captureId"       : capture_id,
            "tauxSimilarite"  : taux_similarite,
            "alerteSimilarite": alerte_similarite,
            "raison"          : raison,
            "heure"           : now.strftime("%H:%M:%S"),
            "date"            : now.strftime("%d/%m/%Y")
        })

        # 5. Alerte si similarité élevée
        if alerte_similarite:
            creer_alerte(
                "similarite_elevee",
                f"Écran potentiellement inactif — similarité : {taux_similarite}%",
                taux_similarite
            )

    except requests.exceptions.ConnectionError:
        print("   ❌ Strapi inaccessible")
    except Exception as e:
        print(f"   ❌ Erreur capture : {e}")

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
            # Souris bougée
            derniere_pos_souris       = (x, y)
            derniere_activite_time    = now
            alerte_inactivite_envoyee = False
            envoyer_souris(x, y, inactive=False, duree=0)
        else:
            # Souris immobile
            if derniere_activite_time is None:
                derniere_activite_time = now
                return

            duree_min = int((now - derniere_activite_time).total_seconds() // 60)

            if duree_min >= INACTIVITE_SEUIL and not alerte_inactivite_envoyee:
                print(f"\n⚠️ Inactivité souris : {duree_min} min — {now.strftime('%H:%M:%S')}")
                alerte_inactivite_envoyee = True
                envoyer_souris(x, y, inactive=True, duree=duree_min)
                creer_alerte(
                    "inactivite_souris",
                    f"Souris immobile depuis {duree_min} minutes",
                    float(duree_min)
                )

    except Exception as e:
        print(f"❌ Erreur souris : {e}")

def envoyer_souris(x, y, inactive, duree):
    try:
        sw, sh = pyautogui.size()
        x_pct  = round((x / sw) * 100)
        y_pct  = round((y / sh) * 100)

        requests.post(
            f"{STRAPI_URL}/api/activite-souris",
            json={"data": {
                "employe"        : config.get("employeId"),
                "positionX"      : x,
                "positionY"      : y,
                "posX_pct"       : x_pct,
                "posY_pct"       : y_pct,
                "inactive"       : inactive,
                "dureeInactivite": duree,
                "timestamp"      : datetime.now().isoformat()
            }},
            timeout=10
        )

        sio.emit("activite_souris", {
            "employeId" : config.get("employeId"),
            "employeNom": config.get("employeNom"),
            "x"         : x, "y": y,
            "x_pct"     : x_pct, "y_pct": y_pct,
            "inactive"  : inactive,
            "duree"     : duree,
            "heure"     : datetime.now().strftime("%H:%M:%S")
        })

    except requests.exceptions.ConnectionError:
        pass
    except Exception as e:
        print(f"❌ Erreur envoi souris : {e}")

# ─────────────────────────────────────────────────────────────
#   ALERTES
# ─────────────────────────────────────────────────────────────
def creer_alerte(type_alerte, message, valeur):
    try:
        requests.post(
            f"{STRAPI_URL}/api/alertes",
            json={"data": {
                "employe"  : config.get("employeId"),
                "type"     : type_alerte,
                "message"  : message,
                "valeur"   : valeur,
                "lu"       : False,
                "timestamp": datetime.now().isoformat()
            }},
            timeout=10
        )

        sio.emit("nouvelle_alerte", {
            "employeId" : config.get("employeId"),
            "employeNom": config.get("employeNom"),
            "type"      : type_alerte,
            "message"   : message,
            "valeur"    : valeur,
            "heure"     : datetime.now().strftime("%H:%M:%S"),
            "date"      : datetime.now().strftime("%d/%m/%Y")
        })

        print(f"🚨 Alerte : [{type_alerte}] {message}")

    except requests.exceptions.ConnectionError:
        pass
    except Exception as e:
        print(f"❌ Erreur alerte : {e}")

# ─────────────────────────────────────────────────────────────
#   CONNEXION SOCKET
# ─────────────────────────────────────────────────────────────
def connecter_socket():
    while True:
        try:
            print(f"🔌 Connexion socket → {SOCKET_URL}")
            sio.connect(SOCKET_URL, transports=["websocket", "polling"])
            break
        except Exception as e:
            print(f"⚠️ Échec : {e} — retry dans 10s")
            time.sleep(10)

# ─────────────────────────────────────────────────────────────
#   MAIN
# ─────────────────────────────────────────────────────────────
def main():
    print("=" * 55)
    print("   🛡️  IOWatch Agent v2.0")
    print("=" * 55)

    # 1. Config ou login
    if not charger_config():
        sys.exit(0)

    print(f"\n   Employé    : {config.get('employeNom')}")
    print(f"   ID         : {config.get('employeId')}")
    print(f"   Strapi     : {STRAPI_URL}")
    print(f"   Socket     : {SOCKET_URL}")
    print(f"   Screenshot : toutes les {SCREENSHOT_INTERVAL//60} min")
    print(f"   Inactivité : alerte après {INACTIVITE_SEUIL} min")
    print(f"   Similarité : alerte si >= {SIMILARITE_SEUIL}%")
    print("\n⏳ En attente du pointage d'arrivée...")
    print("=" * 55 + "\n")

    # 2. Socket
    connecter_socket()

    # 3. Boucle principale
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n🛑 Agent arrêté manuellement")
        if agent_actif:
            arreter_surveillance()
        sio.disconnect()

if __name__ == "__main__":
    main()