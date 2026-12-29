@echo off
set NoDefaultCurrentDirectoryInExePath=1
where node >nul 2>nul || (echo Falta Node.js 22 o superior. Node.js 22 or newer is required: https://nodejs.org & pause & exit /b 1)
node "%~dp0setup.mjs" install %*
pause
