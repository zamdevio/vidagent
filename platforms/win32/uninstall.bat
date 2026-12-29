@echo off
REM vidagent: uninstall - PHASE 1 is headless (smart picker GUI only, no terminal).
REM After you click Continue, PHASE 2 opens a terminal with the live removal log.
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0apps\select-uninstall.ps1"