@rem One line on purpose: this file deletes itself, and cmd reads a script line by line.
@set NoDefaultCurrentDirectoryInExePath=1
@cd /d "%TEMP%" & node "%~dp0setup.mjs" uninstall %* & pause & (goto) 2>nul
