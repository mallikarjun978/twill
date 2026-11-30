# Removes the TWILL background service: deletes the logon task and stops the
# supervisor together with the game server and tunnel it started.
# Files in twill\.runtime are left alone (log, public link, cloudflared.exe).
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $root '.runtime\service.pid'
$taskName = 'TWILL Game Server'

if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
  Write-Host "Removed the '$taskName' logon task." -ForegroundColor Green
}

if (Test-Path $pidFile) {
  $supervisor = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($supervisor -and (Get-Process -Id $supervisor -ErrorAction SilentlyContinue)) {
    # /T also stops the server and cloudflared this supervisor started.
    & taskkill.exe /PID $supervisor /T /F | Out-Null
    Write-Host "Stopped supervisor $supervisor and its processes." -ForegroundColor Green
  }
  Remove-Item $pidFile -ErrorAction SilentlyContinue
}

Write-Host 'TWILL is no longer starting in the background.'
