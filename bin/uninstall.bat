@echo off
rem Session Farm: uninstall for the zip version (the setup.exe version uninstalls from Settings > Apps)
cd /d "%~dp0.."
set "APPDIR=%CD%"
echo.
echo   Removing Session Farm shortcuts and link registration...
where node >nul 2>nul && node "%~dp0..\server\restart.js" --stop
rem Shortcuts are found by what they point to (this folder's launch.vbs), not by name
powershell -NoProfile -Command "$t='%~dp0launch.vbs'; $ws=New-Object -ComObject WScript.Shell; foreach($f in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){ Get-ChildItem -LiteralPath $f -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $ws.CreateShortcut($_.FullName).Arguments -like ('*'+$t+'*') } | ForEach-Object { Remove-Item -LiteralPath $_.FullName; Write-Output ('  removed: '+$_.Name) } }"
reg delete "HKCU\Software\Classes\sessionfarm" /f >nul 2>nul
echo.
echo   Done. Now just delete this folder:
echo   %APPDIR%
echo   (Your Claude login and session history in your .claude folder are not touched.)
echo.
if not defined FARM_NO_PAUSE pause
