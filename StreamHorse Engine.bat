@echo off
setlocal
title StreamHorse Engine
cd /d "%~dp0"

echo ==============================================================
echo             StreamHorse Engine Application Launcher
echo ==============================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js was not found on your computer.
    echo.
    echo Node.js is required to run StreamHorse Engine.
    echo Please download and install the LTS version of Node.js from:
    echo    https://nodejs.org/
    echo.
    echo After installing Node.js, double-click this file again.
    echo ==============================================================
    pause
    exit /b 1
)

if not exist "backend\.env" (
    if exist "backend\.env.example" (
        echo First-time setup: creating backend\.env from template...
        copy /Y "backend\.env.example" "backend\.env" >nul
    )
)

if not exist "backend\node_modules" (
    echo First-time setup: installing backend packages... this only happens once.
    call npm install --prefix backend
    if %errorlevel% neq 0 (
        echo [ERROR] Backend package installation failed. Check your internet connection and try again.
        pause
        exit /b 1
    )
)

if not exist "frontend\node_modules" (
    echo First-time setup: installing frontend packages... this only happens once.
    call npm install --prefix frontend
    if %errorlevel% neq 0 (
        echo [ERROR] Frontend package installation failed. Check your internet connection and try again.
        pause
        exit /b 1
    )
)

set "LAUNCH_ARGS=%*"
if "%LAUNCH_ARGS%"=="" set "LAUNCH_ARGS=-Dev"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch.ps1" %LAUNCH_ARGS%

if %errorlevel% neq 0 (
    echo.
    echo Launcher stopped with an error. Press any key to close...
    pause
)
