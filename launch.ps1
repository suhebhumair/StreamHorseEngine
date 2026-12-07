param(
    [switch]$Rebuild,
    [switch]$Dev
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

# Safe WindowTitle assignment (never throws in headless/non-interactive environments)
try {
    $host.UI.RawUI.WindowTitle = if ($Dev) { "StreamHorse Engine (Dev Mode)" } else { "StreamHorse Engine (Production App Mode)" }
} catch {}

Write-Host "==============================================================" -ForegroundColor Cyan
if ($Dev) {
    Write-Host "     StreamHorse Engine - Development Mode (Dual Server)      " -ForegroundColor Cyan
} else {
    Write-Host "              StreamHorse Engine - Starting Up               " -ForegroundColor Cyan
}
Write-Host "==============================================================" -ForegroundColor Cyan

# 1. Verify Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js is not installed or not in PATH." -ForegroundColor Red
    Write-Host "Please download and install Node.js (LTS) from: https://nodejs.org/" -ForegroundColor Yellow
    Read-Host "Press Enter to exit..."
    exit 1
}

# 2. Initialize backend\.env from backend\.env.example if missing
if (-not (Test-Path "backend\.env") -and (Test-Path "backend\.env.example")) {
    Write-Host "-> Creating backend\.env from backend\.env.example..." -ForegroundColor Yellow
    Copy-Item "backend\.env.example" "backend\.env"
}

# 3. Check & Install Dependencies if missing
if (-not (Test-Path "backend\node_modules")) {
    Write-Host "-> First-time setup: installing packages... this only happens once (backend)." -ForegroundColor Yellow
    npm install --prefix backend
}

if (-not (Test-Path "frontend\node_modules")) {
    Write-Host "-> First-time setup: installing packages... this only happens once (frontend)." -ForegroundColor Yellow
    npm install --prefix frontend
}

# Helper: Fast Port Process Killer
function Stop-PortProcess {
    param([int]$Port)
    try {
        $pids = @()
        $lines = netstat -ano | Select-String ":$Port\s+.*LISTENING"
        foreach ($line in $lines) {
            $parts = $line.ToString().Trim() -split '\s+'
            if ($parts.Count -gt 0) { $pids += $parts[-1] }
        }
        try {
            $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
            if ($conns) { $pids += ($conns | Select-Object -ExpandProperty OwningProcess) }
        } catch {}

        $uniquePids = $pids | Select-Object -Unique | Where-Object { $_ -and $_ -ne '0' -and $_ -ne "$PID" }
        foreach ($p in $uniquePids) {
            Write-Host "-> Freeing port $Port (terminating PID $p)..." -ForegroundColor Yellow
            Stop-Process -Id [int]$p -Force -ErrorAction SilentlyContinue
        }
        if ($uniquePids.Count -gt 0) {
            Start-Sleep -Milliseconds 200
        }
    } catch {}
}

# -------------------------------------------------------------
# MODE A: DUAL-SERVER DEVELOPMENT ENVIRONMENT (-Dev)
# -------------------------------------------------------------
if ($Dev) {
    # Free ports 5000 and 5173
    Stop-PortProcess -Port 5000
    Stop-PortProcess -Port 5173

    # Start Backend as tracked process
    Write-Host "-> Starting Backend API (Port 5000)..." -ForegroundColor Cyan
    $backendProc = Start-Process powershell -WorkingDirectory "$PSScriptRoot\backend" -ArgumentList @(
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-NoExit',
        '-Command',
        "try { `$host.UI.RawUI.WindowTitle = 'StreamHorse Engine - Backend (5000)' } catch {}; node -r dotenv/config src/server.js"
    ) -PassThru

    # Start Frontend as tracked process
    Write-Host "-> Starting Frontend Vite Server (Port 5173)..." -ForegroundColor Cyan
    $frontendProc = Start-Process powershell -WorkingDirectory "$PSScriptRoot\frontend" -ArgumentList @(
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-NoExit',
        '-Command',
        "try { `$host.UI.RawUI.WindowTitle = 'StreamHorse Engine - Frontend (5173)' } catch {}; npm run dev"
    ) -PassThru

    # Dual-Readiness Polling Gate
    function Wait-HttpReady {
        param(
            [string]$Url,
            [string]$ServiceName,
            [int]$TimeoutSeconds = 30
        )
        $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
        while ((Get-Date) -lt $deadline) {
            try {
                $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
                if ($resp.StatusCode -eq 200) {
                    Write-Host "   [OK] $ServiceName is online and responding (HTTP 200)." -ForegroundColor Green
                    return $true
                }
            } catch {
                if ($_.Exception.Response) {
                    try {
                        $code = [int]$_.Exception.Response.StatusCode
                        if ($code -eq 200) {
                            Write-Host "   [OK] $ServiceName is online and responding (HTTP 200)." -ForegroundColor Green
                            return $true
                        }
                    } catch {}
                }
            }
            Start-Sleep -Milliseconds 250
        }
        Write-Host "   [TIMEOUT] $ServiceName did not become ready at $Url within $TimeoutSeconds seconds." -ForegroundColor Red
        return $false
    }

    Write-Host "-> Waiting for Backend API readiness (http://localhost:5000/api/health)..." -ForegroundColor Yellow
    $backendReady = Wait-HttpReady -Url 'http://localhost:5000/api/health' -ServiceName 'Backend API (5000)' -TimeoutSeconds 30

    Write-Host "-> Waiting for Frontend Vite readiness (http://localhost:5173)..." -ForegroundColor Yellow
    $frontendReady = Wait-HttpReady -Url 'http://localhost:5173' -ServiceName 'Frontend Vite (5173)' -TimeoutSeconds 30

    if (-not $backendReady -or -not $frontendReady) {
        Write-Host ""
        Write-Host "[ERROR] Services failed to reach dual-readiness gate." -ForegroundColor Red
        if (-not $backendReady) { Write-Host " - Backend API on port 5000 failed to respond with HTTP 200." -ForegroundColor Red }
        if (-not $frontendReady) { Write-Host " - Frontend Vite on port 5173 failed to respond with HTTP 200." -ForegroundColor Red }
        Write-Host "Please check the respective PowerShell windows for error messages." -ForegroundColor Yellow
        exit 1
    }

    Write-Host ""
    Write-Host "==============================================================" -ForegroundColor Green
    Write-Host " [ONLINE] StreamHorse Dual-Server Dev Environment Active!      " -ForegroundColor Green
    Write-Host " - Backend API:  http://localhost:5000/api/health [HTTP 200]  " -ForegroundColor Green
    Write-Host " - Frontend UI:  http://localhost:5173 [HTTP 200]             " -ForegroundColor Green
    Write-Host "==============================================================" -ForegroundColor Green
    Write-Host "-> Opening Browser at http://localhost:5173..." -ForegroundColor Green
    Write-Host ""

    Start-Process 'http://localhost:5173'

    Write-Host "StreamHorse Engine is running. Leave the PowerShell windows open while working." -ForegroundColor Cyan
    exit 0
}

# -------------------------------------------------------------
# MODE B: PRODUCTION APPLICATION MODE (Default)
# -------------------------------------------------------------

# 1. Check & Build Production Bundle (Auto-detects modified frontend/src files)
$distIndex = "frontend\dist\index.html"
$needsBuild = $Rebuild -or (-not (Test-Path $distIndex))

if (-not $needsBuild) {
    $distTime = (Get-Item $distIndex).LastWriteTime
    $latestSrc = Get-ChildItem "frontend\src" -Recurse -File -ErrorAction SilentlyContinue |
                 Sort-Object LastWriteTime -Descending |
                 Select-Object -First 1

    if ($latestSrc -and $latestSrc.LastWriteTime -gt $distTime) {
        Write-Host "-> Detected changes in frontend/src/ ($($latestSrc.Name) modified at $($latestSrc.LastWriteTime))." -ForegroundColor Yellow
        Write-Host "-> Dist bundle is outdated ($distTime). Auto-rebuilding frontend..." -ForegroundColor Yellow
        $needsBuild = $true
    }
}

if ($needsBuild) {
    Write-Host "-> Building frontend production bundle (npm --prefix frontend run build)..." -ForegroundColor Yellow
    npm --prefix frontend run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Frontend build failed." -ForegroundColor Red
        exit 1
    }
    Write-Host "-> Frontend production bundle ready." -ForegroundColor Green
}

# 2. Free port 5000
Stop-PortProcess -Port 5000

# 3. Background Job to Wait for API Readiness and Pop Up App Window
$appUrl = "http://localhost:5000"
$job = Start-Job -ScriptBlock {
    param($url)
    $deadline = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $deadline) {
        try {
            $res = Invoke-WebRequest -Uri "$url/api/health" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
            if ($res.StatusCode -eq 200) {
                $edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
                if (-not (Test-Path $edge)) {
                    $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
                }

                if (Test-Path $edge) {
                    Start-Process $edge -ArgumentList "--app=$url"
                } else {
                    Start-Process $url
                }
                break
            }
        } catch {
            Start-Sleep -Milliseconds 150
        }
    }
} -ArgumentList $appUrl

Write-Host "-> Starting StreamHorse Server at $appUrl..." -ForegroundColor Green
Write-Host "-> Popping up website in your browser upon readiness..." -ForegroundColor Green
Write-Host "--------------------------------------------------------------" -ForegroundColor Gray
Write-Host " [ONLINE] StreamHorse Engine is active." -ForegroundColor White
Write-Host " Subsystems: Network CRM · YouTube Studio (10 Worlds) · Audience & KPIs" -ForegroundColor White
Write-Host " Controls: Close this window or press Ctrl+C to stop." -ForegroundColor Gray
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host ""

try {
    # 4. Run Server in foreground
    node backend\src\server.js
} finally {
    if ($job) {
        Stop-Job $job -ErrorAction SilentlyContinue
        Remove-Job $job -Force -ErrorAction SilentlyContinue
    }
}
