@echo off
setlocal
title Stop StreamHorse Network
cd /d "%~dp0"

echo ==============================================================
echo             Stopping StreamHorse Network Server               
echo ==============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-server.ps1"

echo.
timeout /t 2 >nul
