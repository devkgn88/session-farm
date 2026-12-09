@echo off
rem Session Farm: install (logic in server\install.js, log in logs\install.log). Runs from the app folder (one up from bin)
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   [X] Node.js not found.
  echo       Install Node.js LTS from https://nodejs.org and run this again.
  echo.
  if not defined FARM_NO_PAUSE pause
  exit /b 1
)
echo.
node "%~dp0..\server\install.js"
set RC=%errorlevel%
echo.
if not "%RC%"=="0" (
  echo   [X] Install failed. See the message above or logs\install.log
) else (
  echo   Done. Session Farm window should be open now ^(or use the desktop icon^).
)
echo.
if not defined FARM_NO_PAUSE pause
exit /b %RC%
