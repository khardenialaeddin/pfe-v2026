# -*- mode: python ; coding: utf-8 -*-
# ============================================================
#   IOWatch-Launcher — mode onedir pour démarrage ultra-rapide
#   ⚡ Optimisé pour un démarrage < 2 secondes
#   Exclut les modules lourds inutilisés par le launcher
# ============================================================

a = Analysis(
    ['launcher.py'],
    pathex=[],
    binaries=[],
    datas=[],
    hiddenimports=[],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        # Le launcher n'a besoin que de http.server + subprocess
        # ⚠️ Approche conservatrice : exclure UNIQUEMENT ce qui est sûr

        # ── Librairies tierces (agent uniquement — 100% sûr) ──
        'tkinter', '_tkinter',
        'PIL', 'Pillow',
        'pyautogui',
        'requests', 'urllib3', 'certifi', 'charset_normalizer', 'idna',
        'socketio', 'engineio',
        'numpy', 'pandas', 'matplotlib', 'scipy',
        'cv2',

        # ── Modules stdlib sans rapport avec http/subprocess ──
        'unittest', 'pydoc', 'doctest',
        'xmlrpc', 'pdb', 'lib2to3',
        'multiprocessing',
        'asyncio',
        'concurrent',
        'sqlite3',
        'distutils',
        'setuptools',
        'pkg_resources',
        'ftplib', 'imaplib', 'smtplib', 'poplib',
        'telnetlib', 'nntplib',
        'turtle', 'antigravity',
    ],
    noarchive=False,
    optimize=2,      # ⚡ Supprime docstrings + asserts
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],              # ← vide = mode onedir (pas de bundling dans l'exe)
    exclude_binaries=True,  # ← clé pour onedir
    name='IOWatch-Launcher',
    debug=False,
    bootloader_ignore_signals=False,
    strip=True,      # ⚡ Strip les symboles de debug → binaire plus léger
    upx=False,       # ⚡ DÉSACTIVÉ — UPX compresse mais ralentit le démarrage
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=['icon.ico'],
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=True,      # ⚡ Strip aussi les dépendances
    upx=False,       # ⚡ DÉSACTIVÉ partout
    name='IOWatch-Launcher',
)
