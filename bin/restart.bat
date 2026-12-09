@echo off
rem Session Farm: restart server (logic in server\restart.js, log in logs\restart.log)
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js not found. Install Node.js and try again.
  echo.
  pause
  exit /b 1
)
echo.
node "%~dp0..\server\restart.js"
set RC=%errorlevel%
echo.
if not "%RC%"=="0" (
  echo   [!] Restart failed. See the message above or logs\restart.log
  pause
  exit /b 1
)
echo   Done. This window will close in a few seconds.
ping -n 4 127.0.0.1 >nul
