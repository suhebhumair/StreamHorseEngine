$WshShell = New-Object -ComObject WScript.Shell
$Desktop = [System.Environment]::GetFolderPath('Desktop')
$ShortcutPath = Join-Path $Desktop "StreamHorse Engine.lnk"
$Root = (Resolve-Path "$PSScriptRoot\..").Path

$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = Join-Path $Root "StreamHorse Engine.bat"
$Shortcut.WorkingDirectory = $Root
$Shortcut.Description = "StreamHorse Engine - Equestrian CRM, 10 Worlds Studio & Livestreams"

$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $edge)) {
    $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
}
if (Test-Path $edge) {
    $Shortcut.IconLocation = "$edge,0"
}
$Shortcut.Save()
Write-Host "-> Desktop shortcut successfully created at: $ShortcutPath" -ForegroundColor Green
