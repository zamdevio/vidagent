@echo off
REM vidagent: setup / repair - PHASE 1 is headless (chooser GUI only, no terminal).
REM After you click Continue, PHASE 2 opens a terminal with the live install log.
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0apps\select-setup.ps1"