# 세션 텃밭 창을 찾아 최소화를 풀고 앞으로 꺼낸다 (launch.vbs 가 부른다)
# - 창 제목을 정확히 확인한다 (VBScript AppActivate는 "세션 피자가게" 같은 다른 창을 텃밭으로 착각했다)
# - Edge가 창을 "최소화" 상태로 기억하고 있으면 새로 열어도 최소화된 채로 열려서, 아이콘을 눌러도 아무 일 없어 보였다
#   -Once : 지금 한 번만 찾아본다. 종료 코드 0 = 찾아서 꺼냄, 1 = 창 없음
#   (없이 부르면 방금 연 창이 뜰 때까지 최대 8초 기다리며 찾는다)
# © 2026 김가남 (Ganam Kim) · MIT License
param([switch]$Once)
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class FarmWin {
  public delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(P f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
}
"@
$ko = "$([char]0xC138)$([char]0xC158) $([char]0xD143)$([char]0xBC2D)"   # "세션 텃밭" (파일 인코딩과 상관없게)
# 제목이 "세션 텃밭" 또는 "(3) 세션 텃밭"(질문 개수)·"Session Farm"인 창만 (다른 창 제목에 섞인 경우는 제외)
$re = '^(\(\d+\) )?(' + [regex]::Escape($ko) + '|Session Farm)$'
$tries = if ($Once) { 1 } else { 16 }
$script:found = $false
for ($try = 0; $try -lt $tries -and -not $script:found; $try++) {
  if ($try) { Start-Sleep -Milliseconds 500 }   # 방금 연 창이면 뜰 때까지 잠깐 기다린다
  [FarmWin]::EnumWindows({ param($h, $l)
    if ([FarmWin]::IsWindowVisible($h)) {
      $s = New-Object System.Text.StringBuilder 300; [void][FarmWin]::GetWindowText($h, $s, 300)
      if ($s.ToString() -match $re) {
        if ([FarmWin]::IsIconic($h)) { [void][FarmWin]::ShowWindow($h, 9) }   # 9 = 원래 크기로
        [void][FarmWin]::SetForegroundWindow($h); $script:found = $true
      }
    }
    $true }, [IntPtr]::Zero) | Out-Null
}
if ($script:found) { exit 0 } else { exit 1 }
