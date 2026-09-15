$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot

Write-Host "=================================" -ForegroundColor Cyan
Write-Host "   StreamHorse Network Booter    " -ForegroundColor Cyan
Write-Host "=================================" -ForegroundColor Cyan

function Wait-HttpReady {
  param(
    [string]$Url,
    [int]$TimeoutSeconds = 45
  )
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    try {
      Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 | Out-Null
      return $true
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }
  return $false
}

Write-Host "-> Starting Backend (Port 5000)..."
Start-Process powershell -WorkingDirectory $Root -ArgumentList @(
  '-NoExit',
  '-Command',
  "Set-Location '$Root\backend'; npm run dev"
)

Write-Host "-> Starting Frontend (Port 5173)..."
Start-Process powershell -WorkingDirectory $Root -ArgumentList @(
  '-NoExit',
  '-Command',
  "Set-Location '$Root\frontend'; npm run dev"
)

Write-Host "-> Waiting for API..."
if (-not (Wait-HttpReady -Url 'http://localhost:5000/api/entities')) {
  Write-Host "-> Backend did not become ready in time. Start it manually with npm run dev in backend/." -ForegroundColor Red
  exit 1
}

Write-Host "-> Triggering Data Sync..." -ForegroundColor Yellow
try {
  Invoke-RestMethod -Method Post -Uri 'http://localhost:5000/api/sync/manual' | Out-Null
  Write-Host "-> Sync successfully started in the background!" -ForegroundColor Green
} catch {
  Write-Host "-> Could not trigger sync automatically: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "-> Opening Browser..."
Start-Process 'http://localhost:5173'

Write-Host "Done. Leave the two PowerShell windows open while you work." -ForegroundColor Cyan
