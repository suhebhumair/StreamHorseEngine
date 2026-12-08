@echo off
setlocal
title StreamHorse Engine - Remote Tablet Access (ngrok)
cd /d "%~dp0"

echo ==============================================================
echo       StreamHorse Engine - Remote Tablet Access (ngrok)
echo ==============================================================
echo.

where ngrok >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] ngrok was not found on your computer.
    echo.
    echo To set up free remote tablet access:
    echo   1. Download ngrok for Windows from: https://ngrok.com/download
    echo   2. Install it ^(or unzip ngrok.exe into a folder in your PATH^).
    echo   3. Create a free account at https://ngrok.com and run once:
    echo        ngrok config add-authtoken YOUR_TOKEN_HERE
    echo.
    echo After installing ngrok, double-click this file again.
    echo ==============================================================
    pause
    exit /b 1
)

echo [REMINDER] Make sure StreamHorse Engine.bat is already running
echo            before sharing the link with Lewis!
echo.

set "TARGET_PORT=5173"
netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>nul
if %errorlevel% neq 0 (
    if exist "frontend\dist\index.html" (
        netstat -ano | findstr ":5000 " | findstr "LISTENING" >nul 2>nul
        if %errorlevel% equ 0 (
            set "TARGET_PORT=5000"
        )
    )
)

echo Send the https://....ngrok-free.dev link shown below to Lewis
echo to open on his tablet. Keep this window open while he uses it.
echo.
echo Starting secure HTTPS tunnel to local port %TARGET_PORT%...
echo ==============================================================
echo.

ngrok http %TARGET_PORT%

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] ngrok stopped with an error.
    echo If this is your first time using ngrok, run:
    echo   ngrok config add-authtoken YOUR_TOKEN_HERE
    echo in Command Prompt first, then try again.
    pause
)
