; ============================================================
;   IOWatch Agent — Installeur Windows
;   Généré avec Inno Setup 6
; ============================================================

[Setup]
AppName=IOWatch Agent
AppVersion=2.0.0
AppPublisher=IOWatch
AppPublisherURL=http://iowatch.com
DefaultDirName={pf}\IOWatch
DefaultGroupName=IOWatch
OutputDir=Output
OutputBaseFilename=IOWatch-Agent-Setup
SetupIconFile=icon.ico
Compression=lzma
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest

[Files]
Source: "dist\IOWatch-Agent.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\IOWatch Agent"; Filename: "{app}\IOWatch-Agent.exe"; IconFilename: "{app}\IOWatch-Agent.exe"
Name: "{userdesktop}\IOWatch Agent"; Filename: "{app}\IOWatch-Agent.exe"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Créer un raccourci sur le bureau"; GroupDescription: "Options:"

[Run]
Filename: "{app}\IOWatch-Agent.exe";
Description: "Lancer IOWatch Agent maintenant";
Flags: postinstall nowait skipifsilent

[Registry]
Root: HKCU;
Subkey: "Software\Microsoft\Windows\CurrentVersion\Run";
ValueType: string;
ValueName: "IOWatchAgent";
ValueData: """{app}\IOWatch-Agent.exe"""

[UninstallRun]
Filename: "taskkill"; Parameters: "/F /IM IOWatch-Agent.exe"; Flags: runhidden; RunOnceId: "KillAgent"

[UninstallDelete]
Type: files; Name: "{app}\agent_config.json"
Type: filesandordirs; Name: "{app}"
