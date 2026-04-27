# ============================================================
#   IOWatch Launcher v3.1
#   Port 9999 — Gère le cycle de vie de l'agent
#   Routes:
#     GET /ping     → health check
#     GET /lancer   → lancer IOWatch-Agent.exe (fenêtre visible)
#     GET /arreter  → tuer le processus agent
#     GET /statut   → état du processus
# ============================================================

from http.server import HTTPServer, BaseHTTPRequestHandler
import subprocess
import os
import sys
import signal
import time
import socket
import shutil

def get_agent_path():
    if getattr(sys, 'frozen', False):
        base = os.path.dirname(sys.executable)
        # Mode onedir : launcher est dans IOWatch\IOWatch-Launcher\
        # Agent est dans IOWatch\ (un niveau au-dessus)
        parent = os.path.dirname(base)
        agent_in_parent = os.path.join(parent, "IOWatch-Agent.exe")
        if os.path.exists(agent_in_parent):
            return agent_in_parent
        # Fallback : même dossier (ancien mode onefile)
        agent_same_dir = os.path.join(base, "IOWatch-Agent.exe")
        if os.path.exists(agent_same_dir):
            return agent_same_dir
        return os.path.join(parent, "IOWatch-Agent.exe")
    else:
        base = os.path.dirname(os.path.abspath(__file__))
        exe_path = os.path.join(base, "IOWatch-Agent.exe")
        if os.path.exists(exe_path):
            return exe_path
        return None  
    
def lancer_agent_dev():
    """Lance agent.py directement en mode développement."""
    base = os.path.dirname(os.path.abspath(__file__))
    agent_script = os.path.join(base, "agent.py")
    if not os.path.exists(agent_script):
        return None, f"agent.py introuvable dans {base}"
    try:
        proc = subprocess.Popen(
            [sys.executable, agent_script],
            creationflags=subprocess.CREATE_NEW_CONSOLE if sys.platform == "win32" else 0
        )
        return proc, None
    except Exception as e:
        return None, str(e)


def _autre_launcher_actif(port):
    """Vérifie si un autre launcher tourne en le pingant."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.3)  # ⚡ Réduit de 1s → 0.3s
            s.connect(("localhost", port))
            return True   # Connexion réussie = un launcher écoute déjà
    except (OSError, ConnectionRefusedError):
        return False  # Pas de launcher actif


agent_process = None

def agent_est_actif():
    """Détecte si l'agent tourne déjà, même si le launcher a été relancé."""
    global agent_process

    if agent_process and agent_process.poll() is None:
        return True

    if sys.platform == "win32":
        agent_path = get_agent_path()
        agent_name = os.path.basename(agent_path) if agent_path else "IOWatch-Agent.exe"
        tasklist = shutil.which("tasklist")
        if not tasklist:
            return False
        try:
            result = subprocess.run(
                [tasklist, "/FI", f"IMAGENAME eq {agent_name}"],
                capture_output=True,
                text=True,
                timeout=2,
                creationflags=subprocess.CREATE_NO_WINDOW
            )
            output = (result.stdout or "").lower()
            return agent_name.lower() in output
        except Exception:
            return False

    return False

class Handler(BaseHTTPRequestHandler):

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin",  "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Type", "application/json")

    def do_OPTIONS(self):
        self.send_response(200)
        self._cors()
        self.end_headers()

    def do_GET(self):
        global agent_process
        self.send_response(200)
        self._cors()
        self.end_headers()

        # ── /ping ────────────────────────────────────────────
        if self.path == "/ping":
            self.wfile.write(b'{"status":"ok","service":"IOWatch Launcher"}')

        # ── /lancer ──────────────────────────────────────────
        elif self.path == "/lancer":
            if agent_est_actif():
                self.wfile.write(b'{"status":"already_running"}')
                return

            agent_path = get_agent_path()

            if agent_path is None:
                # ✅ Mode dev : lancer agent.py directement
                proc, err = lancer_agent_dev()
                if proc:
                    agent_process = proc
                    self.wfile.write(b'{"status":"launched"}')
                else:
                    self.wfile.write(f'{{"status":"error","message":"{err}"}}'.encode())
                return

            if not os.path.exists(agent_path):
                msg = f'{{"status":"error","message":"Agent introuvable: {agent_path}"}}'
                self.wfile.write(msg.encode())
                return

            try:
                flags = 0
                if sys.platform == "win32":
                    flags = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
                agent_process = subprocess.Popen([agent_path], creationflags=flags)
                self.wfile.write(b'{"status":"launched"}')
            except Exception as e:
                self.wfile.write(f'{{"status":"error","message":"{str(e)}"}}'.encode())
        # ── /arreter ─────────────────────────────────────────
        elif self.path == "/arreter":
            if agent_process is None or agent_process.poll() is not None:
                self.wfile.write(b'{"status":"not_running"}')
                return
            try:
                #  terminate() envoie SIGTERM → agent peut nettoyer proprement
                agent_process.terminate()
                self.wfile.write(b'{"status":"stopped"}')
            except Exception as e:
                self.wfile.write(f'{{"status":"error","message":"{e}"}}'.encode())

        # ── /statut ──────────────────────────────────────────
        elif self.path == "/statut":
            running = agent_process is not None and agent_process.poll() is None
            self.wfile.write(f'{{"running":{str(running).lower()}}}'.encode())

        else:
            self.wfile.write(b'{"status":"unknown"}')

    def log_message(self, *args):
        pass  # Silencieux

def main():
    PORT = 9999
    MAX_RETRIES = 5    # ⚡ 5 × 0.2s = 1 seconde max d'attente au boot

    # ── Vérifier si un autre launcher tourne déjà ──
    if _autre_launcher_actif(PORT):
        return  # Un autre launcher est déjà actif, on quitte

    # ── Tentatives de binding (le réseau peut ne pas être prêt au boot) ──
    for attempt in range(MAX_RETRIES):
        try:
            server = HTTPServer(("localhost", PORT), Handler)
            server.serve_forever()
            return  # Ne devrait jamais arriver (serve_forever boucle)
        except OSError:
            # Port ou réseau pas encore prêt au démarrage Windows
            time.sleep(0.2)  # ⚡ Réduit de 0.5s → 0.2s

if __name__ == "__main__":
    main()
