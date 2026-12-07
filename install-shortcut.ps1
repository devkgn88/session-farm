# 바탕화면 + 시작 메뉴에 '세션 텃밭' 바로가기 생성
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ws = New-Object -ComObject WScript.Shell
foreach ($folder in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  $lnk = $ws.CreateShortcut((Join-Path $folder '세션 텃밭.lnk'))
  $lnk.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $lnk.Arguments = "`"$dir\launch.vbs`""
  $lnk.WorkingDirectory = $dir
  $lnk.IconLocation = "$dir\public\farm.ico,0"
  $lnk.Description = 'AI 코딩 세션 텃밭'
  $lnk.Save()
  Write-Output "created: $folder\세션 텃밭.lnk"
}
