Write-Host "-> Checking for running StreamHorse server processes on ports 5000 and 5173..." -ForegroundColor Cyan

@(5000, 5173) | ForEach-Object {
    $port = $_
    $pids = @()

    # Netstat check
    try {
        $lines = netstat -ano | Select-String ":$port\s+.*LISTENING"
        foreach ($line in $lines) {
            $parts = $line.ToString().Trim() -split '\s+'
            if ($parts.Count -gt 0) { $pids += $parts[-1] }
        }
    } catch {}

    # Get-NetTCPConnection check
    try {
        $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
        if ($conns) {
            $pids += ($conns | Select-Object -ExpandProperty OwningProcess)
        }
    } catch {}

    $uniquePids = $pids | Select-Object -Unique | Where-Object { $_ -and $_ -ne '0' -and $_ -ne "$PID" }
    foreach ($p in $uniquePids) {
        $intId = [int]$p
        $proc = Get-Process -Id $intId -ErrorAction SilentlyContinue
        $pName = if ($proc) { $proc.ProcessName } else { "PID $intId" }
        Stop-Process -Id $intId -Force -ErrorAction SilentlyContinue
        Write-Host "-> Stopped $pName (PID $intId) on port $port" -ForegroundColor Yellow
    }
}

Write-Host "-> Ports 5000 and 5173 are clean. StreamHorse Network is stopped." -ForegroundColor Green
