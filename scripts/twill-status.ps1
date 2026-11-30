# Shows whether the background TWILL game service is alive and reachable.
# Run any time, with or without Freebuff open:
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\twill-status.ps1
$root = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $root '.runtime'
$pidFile = Join-Path $runtime 'service.pid'
$urlFile = Join-Path $runtime 'public-url.txt'

$task = Get-ScheduledTask -TaskName 'TWILL Game Server' -ErrorAction SilentlyContinue
if ($task) {
  Write-Host "Logon task : registered" -ForegroundColor Green
} else {
  Write-Host "Logon task : NOT registered (run scripts\install-service.ps1)" -ForegroundColor Yellow
}

$supervisor = $null
if (Test-Path $pidFile) {
  $supervisor = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
}
$alive = $false
if ($supervisor) {
  $process = Get-Process -Id $supervisor -ErrorAction SilentlyContinue
  if ($process) {
    $alive = $true
    Write-Host ("Supervisor : running (pid $supervisor, since " + $process.StartTime + ")") -ForegroundColor Green
  }
}
if (-not $alive) { Write-Host 'Supervisor : not running (it restarts at next logon or within 5 minutes)' -ForegroundColor Yellow }

function Test-Http {
  param([string]$Url)
  try {
    $response = Invoke-WebRequest -Uri "$Url/api/health" -UseBasicParsing -TimeoutSec 8
    return $response.StatusCode -eq 200
  } catch {
    return $false
  }
}

if (Test-Http 'http://127.0.0.1:3101') {
  Write-Host 'Local game : healthy on http://127.0.0.1:3101' -ForegroundColor Green
} else {
  Write-Host 'Local game : not answering on 127.0.0.1:3101' -ForegroundColor Red
}

$url = $null
if (Test-Path $urlFile) { $url = (Get-Content $urlFile -ErrorAction SilentlyContinue | Select-Object -First 1) }
if ($url) {
  if (Test-Http $url) {
    Write-Host "Public link: $url (reachable)" -ForegroundColor Green
  } else {
    Write-Host "Public link: $url (not reachable right now)" -ForegroundColor Red
  }
} else {
  Write-Host 'Public link: not created yet' -ForegroundColor Yellow
}
