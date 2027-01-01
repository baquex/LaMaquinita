# Starts La Maquinita in its production-like stack, opens the browser, and stops the app when the tab is closed.
# Windows twin of scripts/play.sh. Needs Docker Desktop. The leaderboard is kept in a Docker volume between runs.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

$port = if ($env:WEB_PORT) { $env:WEB_PORT } else { "8080" }
$url = "http://localhost:$port"

function Fail($msg) {
  Write-Host ""
  Write-Host $msg -ForegroundColor Red
  Read-Host "Press Enter to close"
  exit 1
}

function Docker-Ready {
  # Windows PowerShell 5.1 turns redirected stderr into a terminating error under "Stop".
  $ErrorActionPreference = "Continue"
  docker info *> $null
  return ($LASTEXITCODE -eq 0)
}

# A full-screen window without tabs or address bar. It has its own small browser profile: with the everyday one,
# a browser that is already open would ignore the full-screen option.
function Open-Game {
  $browsers = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  )
  $browser = $browsers | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $browser) { Start-Process $url; return }
  $browserData = Join-Path $env:LOCALAPPDATA "LaMaquinita\browser"
  Start-Process $browser -ArgumentList "--app=$url", "--start-fullscreen", "--no-first-run", "--no-default-browser-check", "--user-data-dir=`"$browserData`""
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Fail "Docker is not installed. Install Docker Desktop first: https://www.docker.com/products/docker-desktop/"
}
if (-not (Docker-Ready)) {
  Write-Host "Starting Docker Desktop (this can take a minute)..."
  $exe = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
  if (Test-Path $exe) { Start-Process $exe }
  $tries = 0
  while (-not (Docker-Ready)) {
    Start-Sleep -Seconds 3
    $tries++
    if ($tries -gt 80) { Fail "Docker did not start. Open Docker Desktop manually, wait until it says it is running, and try again." }
  }
}

Write-Host "Starting La Maquinita (the first run builds the app and can take several minutes)..."
docker compose -f compose.prod.yml up -d --build
if ($LASTEXITCODE -ne 0) { Fail "Docker could not start the app. See the messages above." }

Write-Host "Waiting for the app..."
$tries = 0
while ($true) {
  try { Invoke-WebRequest -UseBasicParsing "$url/api/games" -TimeoutSec 3 | Out-Null; break } catch {}
  Start-Sleep -Seconds 2
  $tries++
  if ($tries -gt 90) { Fail "The app did not start. Run: docker compose -f compose.prod.yml logs" }
}

Write-Host "Ready: $url" -ForegroundColor Green
Open-Game
Write-Host "Press F11 to leave or enter full screen. Close the game window (Alt+F4) to stop the app. Your leaderboard is saved."

while ($true) {
  Start-Sleep -Seconds 3
  try {
    $r = Invoke-RestMethod "$url/api/presence" -TimeoutSec 3
    if ($r.data.stale -eq $true) { break }
  } catch {}
}

Write-Host "Game closed. Stopping the app..."
docker compose -f compose.prod.yml down
Write-Host "Stopped. Double-click 'Play La Maquinita' again to play."
Start-Sleep -Seconds 3
