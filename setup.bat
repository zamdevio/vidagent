@echo off
REM vidagent: setup / repair (component chooser opens, console hides behind it)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0core\setup.ps1"
pause