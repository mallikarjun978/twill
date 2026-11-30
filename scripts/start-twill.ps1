# Starts the TWILL supervisor in the background with no visible window.
# Used by the "TWILL Game Server" logon task; safe to run by hand too.
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $root '.runtime'
New-Item -ItemType Directory -Force -Path $runtime | Out-Null

$entry = Join-Path $PSScriptRoot 'twill-service.mjs'
if (-not (Test-Path $entry)) { throw "missing $entry" }

# Already running? Leave it alone.
$pidFile = Join-Path $runtime 'service.pid'
if (Test-Path $pidFile) {
  $existing = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($existing -and (Get-Process -Id $existing -ErrorAction SilentlyContinue)) { exit 0 }
}

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
  foreach ($guess in @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe")) {
    if (Test-Path $guess) { $node = $guess; break }
  }
}
if (-not $node) { throw 'Node.js was not found on this computer' }

Start-Process -FilePath $node -ArgumentList @("`"$entry`"") -WorkingDirectory $root -WindowStyle Hidden
