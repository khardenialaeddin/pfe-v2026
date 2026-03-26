[Setup]
AppName=IOWatch Agent
AppVersion=3.0.0
AppPublisher=IOWatch
DefaultDirName={localappdata}\IOWatch
DefaultGroupName=IOWatch
OutputDir=Output
OutputBaseFilename=IOWatch-Agent-Setup
SetupIconFile=icon.ico
Compression=lzma
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest

[Files]
; Installe toujours dans AppData\\Local pour éviter "Access refused" sous Program Files
Source: "dist\IOWatch-Agent.exe"; DestDir: "{localappdata}\IOWatch"; Flags: ignoreversion

[Icons]
Name: "{group}\IOWatch Agent"; Filename: "{localappdata}\IOWatch\IOWatch-Agent.exe"
Name: "{userdesktop}\IOWatch Agent"; Filename: "{localappdata}\IOWatch\IOWatch-Agent.exe"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Créer un raccourci sur le bureau"; GroupDescription: "Options:"

[Run]
Filename: "{localappdata}\IOWatch\IOWatch-Agent.exe"; Description: "Lancer IOWatch Agent maintenant"; Flags: postinstall nowait skipifsilent

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "IOWatchAgent"; ValueData: """{localappdata}\IOWatch\IOWatch-Agent.exe"""

[UninstallRun]
Filename: "taskkill"; Parameters: "/F /IM IOWatch-Agent.exe"; Flags: runhidden; RunOnceId: "KillAgent"

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
; Supprimer aussi le dossier d'installation utilisé (au cas où {app} diffère)
Type: filesandordirs; Name: "{localappdata}\IOWatch"