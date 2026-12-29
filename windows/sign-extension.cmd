@echo off
set NoDefaultCurrentDirectoryInExePath=1
node "%~dp0sign.mjs" --source "%~dp0extension" --out "%~dp0signed"
if not errorlevel 1 explorer "%~dp0signed"
pause
