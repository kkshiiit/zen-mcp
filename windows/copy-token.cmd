@echo off
set NoDefaultCurrentDirectoryInExePath=1
node "%~dp0setup.mjs" token
pause
