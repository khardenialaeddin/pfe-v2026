; ============================================================
;   IOWatch Agent Setup v3.1
;   Agent = onefile  |  Launcher = onedir (démarrage rapide)
; ============================================================

#define MySourceDir "C:\Users\yessi\OneDrive\Desktop\DEVPFE26\agent"

[Setup]
AppName=IOWatch Agent
AppVersion=3.1.0
AppPublisher=IOWatch
DefaultDirName={localappdata}\IOWatch
DefaultGroupName=IOWatch
SourceDir={#MySourceDir}
OutputDir=Output
OutputBaseFilename=IOWatch-Agent-Setup
SetupIconFile=icon.ico
Compression=lzma2/ultra
SolidCompression=yes
LZMANumBlockThreads=4
WizardStyle=modern
PrivilegesRequired=lowest

[Files]
; Agent — fenêtre Tkinter (onefile)
Source: "{#MySourceDir}\dist\IOWatch-Agent.exe"; DestDir: "{localappdata}\IOWatch"; Flags: ignoreversion

; Launcher — serveur HTTP port 9999 (onedir = tout le dossier)
Source: "{#MySourceDir}\dist\IOWatch-Launcher\IOWatch-Launcher.exe"; DestDir: "{localappdata}\IOWatch\IOWatch-Launcher"; Flags: ignoreversion
Source: "{#MySourceDir}\dist\IOWatch-Launcher\_internal\*"; DestDir: "{localappdata}\IOWatch\IOWatch-Launcher\_internal"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\IOWatch Agent";       Filename: "{localappdata}\IOWatch\IOWatch-Agent.exe"
Name: "{userdesktop}\IOWatch Agent"; Filename: "{localappdata}\IOWatch\IOWatch-Agent.exe"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Créer un raccourci sur le bureau"; GroupDescription: "Options:"

[Registry]
; ✅ Launcher au démarrage (seul composant auto-start)
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "IOWatchLauncher"; ValueData: """{localappdata}\IOWatch\IOWatch-Launcher\IOWatch-Launcher.exe"""
; ❌ Supprimer toute ancienne entrée agent (ne doit JAMAIS s'auto-lancer)
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueName: "IOWatchAgent"; Flags: deletevalue
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueName: "IOWatch-Agent"; Flags: deletevalue

[Run]
Filename: "{localappdata}\IOWatch\IOWatch-Launcher\IOWatch-Launcher.exe"; Flags: nowait postinstall skipifsilent; Description: "Démarrer le launcher IOWatch"

[UninstallRun]
Filename: "taskkill"; Parameters: "/F /IM IOWatch-Agent.exe";    Flags: runhidden; RunOnceId: "KillAgent"
Filename: "taskkill"; Parameters: "/F /IM IOWatch-Launcher.exe"; Flags: runhidden; RunOnceId: "KillLauncher"

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\IOWatch"
