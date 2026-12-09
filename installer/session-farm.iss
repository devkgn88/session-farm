; 🌱 세션 텃밭 (Session Farm) 설치 프로그램 — Inno Setup 7
; 직접 부르지 말고 `node installer/build.js` 로 만든다 (버전·파일 목록을 채워 줌).
; © 2026 김가남 (Ganam Kim) · MIT License
;
; 하는 일: 내 계정 폴더(관리자 권한 X)에 설치 → Node.js 없으면 설치 도와줌 → 필요한 패키지 받기
;          → 시작 메뉴·바탕화면 아이콘 → "설정 > 앱"에 등록(거기서 제거)
; 로그인 정보는 건드리지 않는다. Claude 로그인은 앱의 🔑 로그인 버튼(공식 claude auth login)으로.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef Stage
  #define Stage "..\dist\SessionFarm"
#endif

[Setup]
AppId={{9C3E7F1A-5B2D-4E8A-9F61-3A7C2D8B4E10}
AppName=세션 텃밭 (Session Farm)
AppVersion={#AppVersion}
AppVerName=세션 텃밭 (Session Farm) {#AppVersion}
AppPublisher=Ganam Kim (김가남)
AppCopyright=© 2026 김가남 (Ganam Kim) · MIT License
DefaultDirName={userpf}\SessionFarm
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
DisableDirPage=yes
LicenseFile={#Stage}\LICENSE
SetupIconFile={#Stage}\public\farm.ico
UninstallDisplayIcon={app}\public\farm.ico
UninstallDisplayName=세션 텃밭 (Session Farm)
OutputDir=..\dist
OutputBaseFilename=SessionFarm-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ShowLanguageDialog=auto
CloseApplications=no

[Languages]
Name: "ko"; MessagesFile: "compiler:Languages\Korean.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"

[Messages]
ko.FinishedLabel=세션 텃밭 설치가 끝났어요! 🌱%n%n처음이라면 오른쪽 위 🔑 로그인을 눌러 내 Claude 계정으로 로그인해 주세요.
en.FinishedLabel=Session Farm is installed! 🌱%n%nFirst time? Click 🔑 Log in at the top right to sign in with your Claude account.

[CustomMessages]
ko.AppName=세션 텃밭
en.AppName=Session Farm
ko.LaunchApp=세션 텃밭 열기
en.LaunchApp=Open Session Farm
ko.NeedNode=세션 텃밭을 쓰려면 Node.js(무료)가 필요해요.%n%n지금 같이 설치할까요?%n(Windows 기본 설치 도구 winget을 써요. 몇 분 걸리고, 권한 확인 창이 뜰 수 있어요)
en.NeedNode=Session Farm needs Node.js (free).%n%nInstall it now?%n(Uses winget, the Windows package manager. Takes a few minutes and may ask for permission)
ko.NodeMissing=Node.js를 찾지 못했어요.%n방금 열린 nodejs.org에서 LTS 버전을 설치한 뒤, 이 설치 파일을 다시 실행해 주세요.
en.NodeMissing=Node.js was not found.%nInstall the LTS version from nodejs.org (just opened), then run this setup again.
ko.Installing=필요한 패키지를 받는 중이에요... (1~2분, 인터넷 필요)
en.Installing=Downloading required packages... (1-2 min, internet needed)
ko.InstallFailed=필요한 패키지를 받지 못했어요.%n인터넷 연결(회사·학교라면 프록시 설정)을 확인한 뒤 설치 파일을 다시 실행해 주세요.%n%n기록 파일: %1
en.InstallFailed=Could not download the required packages.%nCheck your internet connection (or proxy settings) and run setup again.%n%nLog file: %1

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#Stage}\*"; DestDir: "{app}"; Excludes: "install.bat,uninstall.bat"; Flags: recursesubdirs ignoreversion

[InstallDelete]
; 0.1.2까지는 서버·실행 파일이 앱 폴더 맨 위에 있었다 → 0.1.3부터 server\, bin\로 옮김. 덮어 설치할 때 옛 위치 파일을 지운다
Type: files; Name: "{app}\server.js"
Type: files; Name: "{app}\security.js"
Type: files; Name: "{app}\rules.js"
Type: files; Name: "{app}\picker.js"
Type: files; Name: "{app}\protocol.js"
Type: files; Name: "{app}\flash.js"
Type: files; Name: "{app}\restart.js"
Type: files; Name: "{app}\install.js"
Type: files; Name: "{app}\launch.vbs"
Type: files; Name: "{app}\focus.ps1"
Type: files; Name: "{app}\install-shortcut.ps1"
Type: files; Name: "{app}\다시시작.bat"
Type: files; Name: "{app}\README.en.md"
Type: files; Name: "{app}\CONTRIBUTING.md"

[Icons]
Name: "{userprograms}\{cm:AppName}"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\bin\launch.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\public\farm.ico"
Name: "{userdesktop}\{cm:AppName}"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\bin\launch.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\public\farm.ico"; Tasks: desktopicon

[Registry]
; 서버가 켜질 때 등록하는 sessionfarm:// 링크 — 제거할 때 같이 지운다
Root: HKCU; Subkey: "Software\Classes\sessionfarm"; Flags: uninsdeletekey dontcreatekey

[Run]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\bin\launch.vbs"""; Description: "{cm:LaunchApp}"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
; 설치 뒤에 생긴 것들(패키지·로그·설정·이름표 짝)까지 폴더째 지운다
Type: filesandordirs; Name: "{app}"

[Code]
var
  NodePath: String;

function AddDirs(List, Dirs: String): String;
begin
  if Dirs <> '' then Result := List + ';' + Dirs else Result := List;
end;

{ node.exe 찾기: 지금 PATH → 레지스트리의 PATH(방금 설치한 경우) → 흔한 설치 위치 }
function FindNode(): String;
var
  Paths, P, RegPath: String;
  I: Integer;
begin
  Result := '';
  Paths := GetEnv('PATH');
  if RegQueryStringValue(HKCU, 'Environment', 'Path', RegPath) then Paths := AddDirs(Paths, RegPath);
  if RegQueryStringValue(HKLM, 'SYSTEM\CurrentControlSet\Control\Session Manager\Environment', 'Path', RegPath) then Paths := AddDirs(Paths, RegPath);
  Paths := AddDirs(Paths, GetEnv('ProgramW6432') + '\nodejs;' + GetEnv('ProgramFiles') + '\nodejs;' + ExpandConstant('{localappdata}') + '\Programs\nodejs;C:\nvm4w\nodejs;' + GetEnv('NVM_SYMLINK'));
  while Paths <> '' do
  begin
    I := Pos(';', Paths);
    if I = 0 then begin P := Paths; Paths := ''; end
    else begin P := Copy(Paths, 1, I - 1); Delete(Paths, 1, I); end;
    P := Trim(RemoveQuotes(P));
    if Pos('%', P) > 0 then P := '';
    if (P <> '') and FileExists(AddBackslash(P) + 'node.exe') then
    begin
      Result := AddBackslash(P) + 'node.exe';
      Exit;
    end;
  end;
end;

procedure StopServer(AppDir: String);
var
  RC: Integer;
begin
  if NodePath = '' then Exit;
  { 0.1.3부터 server\restart.js — 0.1.2 이하를 덮어 설치할 때는 맨 위의 옛 restart.js }
  if FileExists(AppDir + '\server\restart.js') then
    Exec(NodePath, '"' + AppDir + '\server\restart.js" --stop', AppDir, SW_HIDE, ewWaitUntilTerminated, RC)
  else if FileExists(AppDir + '\restart.js') then
    Exec(NodePath, '"' + AppDir + '\restart.js" --stop', AppDir, SW_HIDE, ewWaitUntilTerminated, RC);
end;

{ 파일을 복사하기 전: Node 확인(없으면 설치 도와주기) · 예전 버전 서버 끄기 }
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  RC: Integer;
begin
  Result := '';
  NodePath := FindNode();
  if (NodePath = '') and (MsgBox(CustomMessage('NeedNode'), mbConfirmation, MB_YESNO) = IDYES) then
  begin
    Exec('winget', 'install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements', '', SW_SHOW, ewWaitUntilTerminated, RC);
    NodePath := FindNode();
  end;
  if NodePath = '' then
  begin
    ShellExec('open', 'https://nodejs.org/', '', '', SW_SHOWNORMAL, ewNoWait, RC);
    Result := CustomMessage('NodeMissing');
    Exit;
  end;
  StopServer(ExpandConstant('{app}'));
end;

{ 파일을 복사한 뒤: 필요한 패키지 받기 (install.js — 바로가기·창 열기는 설치 프로그램이 함) }
procedure CurStepChanged(CurStep: TSetupStep);
var
  RC: Integer;
  App: String;
begin
  if CurStep <> ssPostInstall then Exit;
  App := ExpandConstant('{app}');
  WizardForm.StatusLabel.Caption := CustomMessage('Installing');
  WizardForm.ProgressGauge.Style := npbstMarquee;
  if not Exec(ExpandConstant('{cmd}'), '/s /c "set FARM_NO_SHORTCUT=1&& set FARM_NO_LAUNCH=1&& "' + NodePath + '" "' + App + '\server\install.js""', App, SW_HIDE, ewWaitUntilTerminated, RC) or (RC <> 0) then
    MsgBox(FmtMessage(CustomMessage('InstallFailed'), [App + '\logs\install.log']), mbError, MB_OK);
  WizardForm.ProgressGauge.Style := npbstNormal;
end;

{ 제거할 때: 서버부터 끈다 (그래야 폴더를 지울 수 있음) }
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
  begin
    NodePath := FindNode();
    StopServer(ExpandConstant('{app}'));
  end;
end;
