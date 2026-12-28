@echo off
REM vidagent: uninstall / clean up (smart picker - only shows what's detected)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0core\uninstall.ps1"
pause