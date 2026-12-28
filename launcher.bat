@echo off
REM vidagent: GUI launcher (headless - no console window behind the GUI)
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0apps\launcher.ps1"