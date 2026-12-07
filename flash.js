// 작업 표시줄 깜빡이기 — Windows 알림이 꺼져 있어도 보이는 신호.
// 제목에 "세션 텃밭"가 들어간 창을 찾아 작업 표시줄 버튼을 주황색으로 깜빡인다 (창을 열면 멈춤).
const { spawn } = require('child_process');

const TITLE = '세션 텃밭';
const MIN_GAP = 4000; // 너무 자주 부르지 않게
let last = 0;

// PowerShell + Win32 FlashWindowEx. 한글 제목이 깨지지 않게 -EncodedCommand(UTF-16)로 넘긴다
const SCRIPT = `
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Runtime.InteropServices;
public static class FarmFlash {
  [StructLayout(LayoutKind.Sequential)] public struct FLASHWINFO { public uint cbSize; public IntPtr hwnd; public uint dwFlags; public uint uCount; public uint dwTimeout; }
  [DllImport("user32.dll")] static extern bool FlashWindowEx(ref FLASHWINFO p);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  public static int Flash(string title) {
    int n = 0; IntPtr fg = GetForegroundWindow();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h) || h == fg) return true;
      var sb = new StringBuilder(512); GetWindowText(h, sb, 512);
      if (sb.ToString().Contains(title)) {
        var f = new FLASHWINFO(); f.cbSize = (uint)Marshal.SizeOf(f); f.hwnd = h;
        f.dwFlags = 2 | 12; // 작업 표시줄만, 창이 앞으로 올 때까지 계속
        FlashWindowEx(ref f); n++;
      }
      return true;
    }, IntPtr.Zero);
    return n;
  }
}
"@
[FarmFlash]::Flash('${TITLE}')
`;
const ENCODED = Buffer.from(SCRIPT, 'utf16le').toString('base64');

function flash() {
  if (process.platform !== 'win32') return Promise.resolve(0);
  if (Date.now() - last < MIN_GAP) return Promise.resolve(-1);
  last = Date.now();
  return new Promise(res => {
    const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', ENCODED], { windowsHide: true });
    let out = '';
    p.stdout.on('data', d => (out += d));
    p.on('error', () => res(0));
    p.on('close', () => res(Number(String(out).trim().split(/\s+/).pop()) || 0));
  });
}

// 텃밭 창이 아직 떠 있는지 (서버가 스스로 꺼지기 전에 확인). 못 알아내면 -1 → 끄지 않는 쪽으로
const OPEN_SCRIPT = `
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Runtime.InteropServices;
public static class FarmWin {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  public static int Count(string a, string b) {
    int n = 0;
    EnumWindows((h, l) => { var sb = new StringBuilder(512); GetWindowText(h, sb, 512); var t = sb.ToString(); if (t.Contains(a) || t.Contains(b)) n++; return true; }, IntPtr.Zero);
    return n;
  }
}
"@
[FarmWin]::Count('${TITLE}', 'Session Farm')
`;
const OPEN_ENCODED = Buffer.from(OPEN_SCRIPT, 'utf16le').toString('base64');
function windowOpen() {
  if (process.platform !== 'win32') return Promise.resolve(0);
  return new Promise(res => {
    const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', OPEN_ENCODED], { windowsHide: true });
    let out = '';
    const t = setTimeout(() => { p.kill(); res(-1); }, 20000);
    p.stdout.on('data', d => (out += d));
    p.on('error', () => { clearTimeout(t); res(-1); });
    p.on('close', () => { clearTimeout(t); const n = Number(String(out).trim().split(/\s+/).pop()); res(Number.isFinite(n) && String(out).trim() !== '' ? n : -1); });
  });
}

module.exports = { flash, windowOpen };
