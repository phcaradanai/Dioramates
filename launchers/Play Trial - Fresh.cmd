@echo off
setlocal
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Dioramates launcher needs Node.js on PATH. Install Node.js or run the installed Dioramates.exe directly.
  pause
  exit /b 1
)
node "%~dp0..\tools\play.mjs" trial --fresh
if errorlevel 1 pause
endlocal
