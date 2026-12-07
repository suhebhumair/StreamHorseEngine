@echo off
setlocal
title Create StreamHorse Engine Desktop Shortcut
cd /d "%~dp0"

echo ==============================================================
echo        StreamHorse Engine - Create Desktop Shortcut           
echo ==============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\create-shortcut.ps1"

echo.
echo You can now launch StreamHorse Engine directly from your Desktop!
echo.
pause
