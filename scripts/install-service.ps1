# Installs TWILL as a per-user background service:
#   - registers the "TWILL Game Server" task to start at every Windows logon
#   - starts it right now, hidden
#   - waits for the game server and prints the public link
#
# Run from anywhere:  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-service.ps1
# No administrator rights are needed.
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $root '.runtime'
$urlFile = Join-Path $runtime 'public-url.txt'
$launcher = Join-Path $PSScriptRoot 'start-twill.ps1'
$taskName = 'TWILL Game Server'

foreach ($needed in @($launcher, (Join-Path $PSScriptRoot 'twill-service.mjs'))) {
  if (-not (Test-Path $needed)) { throw "missing $needed" }
}
if (-not (Test-Path (Join-Path $root 'node_modules\tsx\dist\cli.mjs'))) {
  throw 'run "npm install" in the twill folder first'
}
New-Item -ItemType Directory -Force -Path $runtime | Out-Null

$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$action = New-ScheduledTaskAction -Execute $powershell `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`""
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
# A second, time-based trigger every minute is the watchdog: the launcher exits
# at once when the supervisor is already alive, so this only does anything if the
# supervisor ever dies (a reboot, a crash, or a Windows update).
$watchdogTrigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(1)) `
  -RepetitionInterval (New-TimeSpan -Minutes 1)
$triggers = @($logonTrigger, $watchdogTrigger)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers `
  -Settings $settings -Principal $principal -Force `
  -Description 'Keeps the TWILL game server and its public tunnel running in the background.' | Out-Null

Start-ScheduledTask -TaskName $taskName

function Test-Port {
  param([int]$Port)
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $client.Connect('127.0.0.1', $Port)
    $client.Close()
    return $true
  } catch {
    return $false
  }
}

$deadline = (Get-Date).AddSeconds(75)
while ((Get-Date) -lt $deadline -and -not (Test-Port -Port 3101)) { Start-Sleep -Milliseconds 1000 }
if (-not (Test-Port -Port 3101)) {
  throw "the game server did not open port 3101 - see $runtime\twill-service.log"
}

$url = $null
while ((Get-Date) -lt $deadline -and -not $url) {
  if (Test-Path $urlFile) { $url = (Get-Content $urlFile -ErrorAction SilentlyContinue | Select-Object -First 1) }
  if (-not $url) { Start-Sleep -Milliseconds 1000 }
}
# The first run downloads cloudflared and the link appears a few seconds later.
if (-not $url) {
  Start-Sleep -Seconds 10
  if (Test-Path $urlFile) { $url = (Get-Content $urlFile -ErrorAction SilentlyContinue | Select-Object -First 1) }
}

Write-Host ''
Write-Host "TWILL task '$taskName' is registered and running." -ForegroundColor Green
Write-Host 'It starts by itself at every Windows logon and restarts within a minute if it ever dies,'
Write-Host 'so closing Freebuff (or anything else) no longer stops the game.'
if ($url) {
  Write-Host "Public link: $url" -ForegroundColor Cyan
} else {
  Write-Host "The tunnel is still starting - the link is written to $urlFile" -ForegroundColor Yellow
}
Write-Host "Log: $runtime\twill-service.log"
Write-Host 'Stop it any time with scripts\uninstall-service.ps1'
