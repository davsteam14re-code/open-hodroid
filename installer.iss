; open HoDroid - instalador (Inno Setup)
; Licenca: AGPL-3.0-or-later

[Setup]
AppId={{7C2E4B7A-9D10-4C55-B0F4-OPENHODROID01}
AppName=open HoDroid
AppVersion=0.1.0
AppPublisher=open HoDroid
AppPublisherURL=https://github.com/davsteam14re-code/open-hodroid
DefaultDirName={autopf}\open HoDroid
DefaultGroupName=open HoDroid
DisableProgramGroupPage=yes
OutputDir=dist
OutputBaseFilename=open-hodroid-setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\open-hodroid.exe

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na &área de trabalho"; GroupDescription: "Atalhos:"
Name: "autostart"; Description: "Iniciar junto com o &Windows"; GroupDescription: "Início automático:"

[Files]
Source: "dist\open-hodroid.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\open HoDroid"; Filename: "{app}\open-hodroid.exe"
Name: "{group}\Desinstalar open HoDroid"; Filename: "{uninstallexe}"
Name: "{autodesktop}\open HoDroid"; Filename: "{app}\open-hodroid.exe"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "openHoDroid"; ValueData: """{app}\open-hodroid.exe"""; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{app}\open-hodroid.exe"; Description: "Abrir o open HoDroid agora"; Flags: nowait postinstall skipifsilent
