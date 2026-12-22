; The Windows installer (Inno Setup 6): the portable folder of tools/build-windows.sh, installed into Program Files, with
; LampaServer.exe (the tray program), shortcuts, start with Windows and firewall rules, so a TV reaches it without Windows asking. Built and tested by
; .github/workflows/windows.yml: ISCC /DSrc=<the lampa-server folder> /DVersion=<x.y.z> setup.iss

#ifndef Src
  #define Src "..\..\dist\lampa-server"
#endif
#ifndef Version
  #define Version "1.0.0"
#endif

[Setup]
AppId={{6F1C8D52-4B0E-4C1A-9A57-3E2B7D1F0A11}
AppName=LampaX Server
AppVersion={#Version}
AppPublisher=lampa-torbox
AppPublisherURL=https://github.com/EdemBey/lampa-torbox
DefaultDirName={autopf}\Lampa Server
DefaultGroupName=Lampa Server
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputBaseFilename=LampaServer-Setup
SetupIconFile={#Src}\lampa.ico
UninstallDisplayIcon={app}\lampa.ico
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; Russian Windows gets Russian without asking
ShowLanguageDialog=auto
; a running server holds its files: closed for the update (its job ends node and TorrServer with it), started again from the last page
CloseApplications=force
RestartApplications=no
; the shortcuts and the autostart are the installing user's own (data lives in their profile too)
UsedUserAreasWarning=no

[Languages]
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
ru.Autostart=Запускать сервер вместе с Windows
en.Autostart=Start the server with Windows
ru.Desktop=Ярлык на рабочем столе
en.Desktop=Desktop shortcut
ru.StartNow=Запустить Lampa
en.StartNow=Start Lampa
ru.Settings=Настройки (токены Alloha и Turbo)
en.Settings=Settings (Alloha and Turbo tokens)

[Tasks]
Name: "desktop"; Description: "{cm:Desktop}"
Name: "autostart"; Description: "{cm:Autostart}"

[Files]
Source: "{#Src}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[INI]
; installed.txt tells LampaServer.exe that settings and torrents live in %LOCALAPPDATA%\Lampa Server, not next to it
Filename: "{app}\installed.txt"; Section: "Lampa Server"; Key: "installed"; String: "1"

[InstallDelete]
; the console launcher of versions before the tray program
Type: files; Name: "{app}\start.cmd"
; the autostart shortcut is made again below when its box is ticked (an old one pointed to start.cmd)
Type: files; Name: "{userstartup}\Lampa Server.lnk"

[Dirs]
; the settings shortcut opens a file here before the first start writes it
Name: "{localappdata}\Lampa Server"; Flags: uninsneveruninstall

[Icons]
Name: "{autoprograms}\Lampa"; Filename: "{app}\LampaServer.exe"; WorkingDir: "{app}"
Name: "{autodesktop}\Lampa"; Filename: "{app}\LampaServer.exe"; WorkingDir: "{app}"; Tasks: desktop
Name: "{userstartup}\Lampa Server"; Filename: "{app}\LampaServer.exe"; Parameters: "/autostart"; WorkingDir: "{app}"; Tasks: autostart
Name: "{autoprograms}\{cm:Settings}"; Filename: "{win}\notepad.exe"; Parameters: """{localappdata}\Lampa Server\settings.txt"""

[Run]
Filename: "{app}\LampaServer.exe"; WorkingDir: "{app}"; Description: "{cm:StartNow}"; Flags: postinstall nowait runasoriginaluser skipifsilent

[UninstallRun]
; the tray program asked to stop (its job ends node, TorrServer and ffmpeg), then whatever of this folder still runs
Filename: "{app}\LampaServer.exe"; Parameters: "/exit"; Flags: runhidden waituntilterminated; RunOnceId: "exit"
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-nop -c ""Start-Sleep 2; Get-Process LampaServer,node,TorrServer,ffmpeg -EA 0 | ? {{ $_.Path -like '{app}\*' } | Stop-Process -Force"""; Flags: runhidden; RunOnceId: "stop"

[UninstallDelete]
; the installed copy's own leftovers; the user's settings and torrents in %LOCALAPPDATA% stay
Type: filesandordirs; Name: "{app}"

[Code]
// Firewall rules through Windows' own firewall API (HNetCfg) inside Setup: no netsh child, which a PC short of desktop
// heap fails to start (0xC0000142, an error box per rule; seen 2026-12-22)
procedure FwRemove(Name: String);
var
  Policy: Variant;
  I: Integer;
begin
  try
    Policy := CreateOleObject('HNetCfg.FwPolicy2');
    for I := 1 to 5 do Policy.Rules.Remove(Name); // duplicates too; a missing name is no error
  except
    Log('firewall: ' + GetExceptionMessage);
  end;
end;

procedure FwAdd(Name, App, Ports, Remote: String; Protocol: Integer);
var
  Policy, Rule: Variant;
begin
  try
    Policy := CreateOleObject('HNetCfg.FwPolicy2');
    Rule := CreateOleObject('HNetCfg.FWRule');
    Rule.Name := Name;
    Rule.ApplicationName := App;
    Rule.Protocol := Protocol; // before the ports: a port needs TCP or UDP
    if Ports <> '' then Rule.LocalPorts := Ports;
    if Remote <> '' then Rule.RemoteAddresses := Remote;
    Rule.Direction := 1; // inbound
    Rule.Action := 1; // allow
    Rule.Profiles := 2147483647; // all: a home Wi-Fi is often marked Public
    Rule.Enabled := True;
    Policy.Rules.Add(Rule);
  except
    Log('firewall: ' + GetExceptionMessage);
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
  begin
    FwRemove('Lampa Server');
    FwRemove('Lampa Server TorrServer');
    // the server's port for the local network only
    FwAdd('Lampa Server', ExpandConstant('{app}\bin\node.exe'), '8790', 'LocalSubnet', 6);
    // TorrServer's peers (6881, server/torrserver.mjs) come from anywhere; its web port listens on 127.0.0.1 only
    FwAdd('Lampa Server TorrServer', ExpandConstant('{app}\bin\TorrServer.exe'), '', '', 256);
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
  begin
    FwRemove('Lampa Server');
    FwRemove('Lampa Server TorrServer');
  end;
end;
