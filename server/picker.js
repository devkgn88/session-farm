// 📂 작업 폴더 고르기 — Windows 기본 폴더 선택 창(탐색기 모양, 주소창에 경로 붙여넣기 가능)을 띄운다.
// 텃밭 서버가 같은 PC에서 돌기 때문에 가능. 폴더 이름(경로)만 돌려주고 안의 파일은 읽지 않는다.
const { spawn } = require('child_process');
const fs = require('fs');

// IFileOpenDialog + FOS_PICKFOLDERS (예전 트리 모양 FolderBrowserDialog 대신 새 모양)
// 결과 경로는 한글이 깨지지 않게 UTF-8 base64로 출력. 시작 폴더는 환경변수로 받는다(명령 주입 방지)
const SCRIPT = `
$ErrorActionPreference = 'Stop'
try {
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
[ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")] class FarmFileOpenDialog {}
[ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IFarmShellItem {
  void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
  void GetParent(out IFarmShellItem ppsi);
  void GetDisplayName(uint sigdn, [MarshalAs(UnmanagedType.LPWStr)] out string name);
  void GetAttributes(uint mask, out uint attribs);
  void Compare(IFarmShellItem psi, uint hint, out int order);
}
[ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IFarmFileDialog {
  [PreserveSig] int Show(IntPtr parent);
  void SetFileTypes(uint c, IntPtr f);
  void SetFileTypeIndex(uint i);
  void GetFileTypeIndex(out uint i);
  void Advise(IntPtr sink, out uint cookie);
  void Unadvise(uint cookie);
  void SetOptions(uint fos);
  void GetOptions(out uint fos);
  void SetDefaultFolder(IFarmShellItem si);
  void SetFolder(IFarmShellItem si);
  void GetFolder(out IFarmShellItem si);
  void GetCurrentSelection(out IFarmShellItem si);
  void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string n);
  void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string n);
  void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string t);
  void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string t);
  void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string t);
  void GetResult(out IFarmShellItem si);
}
public static class FarmPick {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, ref Guid riid, out IFarmShellItem item);
  public static string Pick(IntPtr owner, string start, string title, string ok) {
    var dlg = (IFarmFileDialog)new FarmFileOpenDialog();
    uint o; dlg.GetOptions(out o);
    dlg.SetOptions(o | 0x20 | 0x40 | 0x800); // 폴더 고르기 · 실제 파일 시스템만 · 있는 경로만
    dlg.SetTitle(title); dlg.SetOkButtonLabel(ok);
    if (!String.IsNullOrEmpty(start) && System.IO.Directory.Exists(start)) {
      try { Guid g = typeof(IFarmShellItem).GUID; IFarmShellItem si; SHCreateItemFromParsingName(start, IntPtr.Zero, ref g, out si); dlg.SetFolder(si); } catch {}
    }
    if (dlg.Show(owner) != 0) return null; // 취소
    IFarmShellItem res; dlg.GetResult(out res);
    string p; res.GetDisplayName(0x80058000, out p); // SIGDN_FILESYSPATH
    return p;
  }
}
"@
if ($env:FARM_PICK_DRY) { 'DRY'; exit }
Add-Type -AssemblyName System.Windows.Forms
# 보이지 않는 맨 위 창을 주인으로 삼아 선택 창이 텃밭 창 뒤에 숨지 않게 한다
$f = New-Object System.Windows.Forms.Form
$f.TopMost = $true; $f.ShowInTaskbar = $false; $f.FormBorderStyle = 'None'; $f.Opacity = 0
$f.StartPosition = 'CenterScreen'; $f.Size = New-Object System.Drawing.Size(1, 1)
$f.Show(); $f.Activate()
try { $r = [FarmPick]::Pick($f.Handle, $env:FARM_PICK_START, '새로 심기 — 작업 폴더 고르기', '이 폴더로') } finally { $f.Close() }
if ($r) { 'OK:' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($r)) } else { 'CANCEL' }
} catch { 'ERR:' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($_.Exception.Message)) }
`;
const ENCODED = Buffer.from(SCRIPT, 'utf16le').toString('base64');

let busy = false;
function pickFolder(start, { dry = false } = {}) {
  if (process.platform !== 'win32') return Promise.resolve({ error: 'Windows에서만 쓸 수 있어요.' });
  if (busy) return Promise.resolve({ busy: true });
  busy = true;
  return new Promise(resolve => {
    const env = { ...process.env, FARM_PICK_START: start && fs.existsSync(start) ? start : '' };
    if (dry) env.FARM_PICK_DRY = '1'; else delete env.FARM_PICK_DRY;
    const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', ENCODED], { env, windowsHide: true });
    let out = '';
    const timer = setTimeout(() => p.kill(), 10 * 60 * 1000); // 10분 넘게 열어 두면 닫는다
    p.stdout.on('data', d => (out += d));
    p.on('error', e => { clearTimeout(timer); busy = false; resolve({ error: e.message }); });
    p.on('close', () => {
      clearTimeout(timer); busy = false;
      const line = String(out).trim().split(/\r?\n/).pop() || '';
      const dec = s => Buffer.from(s, 'base64').toString('utf8');
      if (line === 'DRY') return resolve({ dry: true });
      if (line === 'CANCEL') return resolve({ cancelled: true });
      if (line.startsWith('OK:')) {
        const dir = dec(line.slice(3));
        try { if (fs.statSync(dir).isDirectory()) return resolve({ path: dir }); } catch {}
        return resolve({ error: '고른 폴더를 찾을 수 없어요.' });
      }
      if (line.startsWith('ERR:')) return resolve({ error: dec(line.slice(4)) });
      resolve({ error: '폴더 선택 창을 띄우지 못했어요.' });
    });
  });
}

module.exports = { pickFolder };
