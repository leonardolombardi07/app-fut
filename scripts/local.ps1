<#
  The whole app on this machine with the real API: one command.

    .\scripts\local.ps1                    start it (builds, migrates, seeds sample data the first time)
    .\scripts\local.ps1 -Scope             the same with READ_SCOPE=on (each person reads only their groups)
    .\scripts\local.ps1 -Reset             throw the local data away first and seed again
    .\scripts\local.ps1 -As player-pedro   also print a link that makes you that sample player

  The web app is on http://localhost:3300, the API on 3301.
  Signing in: open the claim link this prints, press "Entrar", type any email address, then
  open the sign-in link that shows in the small "sign-in links" window (a development build
  writes emails to its log instead of sending them). Back on the claim link, confirm the profile.
  Ctrl+C here stops everything. The data and the API's log live in apps/api/.data, which git
  ignores. The steps this wraps are in docs/backend.md, "Running it locally".
#>
param(
  [switch]$Scope,
  [switch]$Reset,
  [string]$As = ''
)

$root = Split-Path -Parent $PSScriptRoot
$api = Join-Path $root 'apps\api'
$data = Join-Path $api '.data'
$log = Join-Path $data 'api.log'
$web = 'http://localhost:3300'
$apiUrl = 'http://localhost:3301'

function Stop-With([string]$message) {
  Write-Host $message -ForegroundColor Red
  exit 1
}

<# A native command with its output: stderr never stops the script (Windows PowerShell 5.1). #>
function Invoke-Quiet([string]$command) {
  cmd /c "$command 2>&1"
}

foreach ($port in 3300, 3301) {
  if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    Stop-With "Port $port is in use: stop what is running there first."
  }
}

if ($Reset -and (Test-Path $data)) { Remove-Item -Recurse -Force $data }
New-Item -ItemType Directory -Force $data | Out-Null

# The same secrets on every run, so a sign-in survives a restart. Local only.
$secretsFile = Join-Path $data 'local-secrets.json'
if (-not (Test-Path $secretsFile)) {
  @{
    admin   = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    auth    = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    forward = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
  } | ConvertTo-Json | Out-File -Encoding ascii $secretsFile
}
$secrets = Get-Content -Raw $secretsFile | ConvertFrom-Json

# Run directly (not through pnpm local) this is the caller's own shell: what is set here is put back at the end.
$names = 'DATABASE_URL', 'PORT', 'ADMIN_TOKEN', 'AUTH_SECRET', 'AUTH_URL', 'FORWARD_SECRET', 'SEED_ALLOWED', 'APP_URL', 'READ_SCOPE', 'API_URL', 'VITE_PROTOTYPE'
$before = @{}
foreach ($name in $names) { $before[$name] = [Environment]::GetEnvironmentVariable($name) }
$startedIn = Get-Location
$apiProcess = $null
$linksProcess = $null

try {

$env:DATABASE_URL = 'pglite://./.data/pglite'
$env:PORT = '3301'
$env:ADMIN_TOKEN = $secrets.admin
$env:AUTH_SECRET = $secrets.auth
$env:AUTH_URL = $web
$env:FORWARD_SECRET = $secrets.forward
$env:SEED_ALLOWED = '1'
$env:APP_URL = $apiUrl
if ($Scope) { $env:READ_SCOPE = 'on' } else { Remove-Item Env:READ_SCOPE -ErrorAction SilentlyContinue }

Set-Location $api
Write-Host '1/4 Building the API (development build)...'
Invoke-Quiet 'pnpm build:development' | Out-Null
if ($LASTEXITCODE -ne 0) { Stop-With 'The API build failed: run "pnpm build:development" in apps/api to see why.' }

Write-Host '2/4 Applying migrations...'
Invoke-Quiet 'node scripts/migrate.mjs' | Out-Null
if ($LASTEXITCODE -ne 0) { Stop-With 'The migrations failed: run "node scripts/migrate.mjs" in apps/api to see why.' }

Write-Host '3/4 Starting the API (its log: apps/api/.data/api.log)...'
Set-Content -Path $log -Value '' -Encoding ascii
$apiProcess = Start-Process node -PassThru -WindowStyle Hidden -WorkingDirectory $api `
  -ArgumentList 'dist/node.mjs' -RedirectStandardOutput $log -RedirectStandardError (Join-Path $data 'api.err.log')

# A small window that shows only the sign-in links the API "emails".
$watch = @"
`$host.UI.RawUI.WindowTitle = 'app-fut: sign-in links'
Write-Host 'Sign-in links appear here after you ask for one on the Entrar page.' -ForegroundColor Green
Get-Content -Wait -Path '$log' | ForEach-Object {
  if (`$_ -match 'email\.development') {
    foreach (`$m in [regex]::Matches(`$_, 'https?://[^\s"\\]+')) { Write-Host ''; Write-Host `$m.Value -ForegroundColor Cyan }
  }
}
"@
$watchFile = Join-Path $data 'watch-links.ps1'
Set-Content -Path $watchFile -Value $watch -Encoding ascii
$linksProcess = Start-Process powershell -PassThru -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $watchFile)

  $up = $false
  foreach ($try in 1..40) {
    Start-Sleep -Milliseconds 500
    Invoke-Quiet 'node scripts/backend.mjs health' | Out-Null
    if ($LASTEXITCODE -eq 0) { $up = $true; break }
  }
  if (-not $up) { Stop-With 'The API did not answer on 3301: read apps/api/.data/api.err.log.' }

  # Row upgrades of this build (a release runs them; here nothing else would).
  $upgraded = Invoke-Quiet 'node scripts/migrate.mjs upgrade'
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'A row upgrade failed. It said:' -ForegroundColor Red
    $upgraded | ForEach-Object { Write-Host "  $_" }
  }

  $seeded = Invoke-Quiet 'node scripts/backend.mjs seed'
  Write-Host ''
  if ($LASTEXITCODE -eq 0) {
    Write-Host 'Sample data created. The claim link makes you the organizer:' -ForegroundColor Green
    $seeded | ForEach-Object { Write-Host ("  $_" -replace [regex]::Escape($apiUrl), $web) }
  } else {
    Write-Host 'No sample data created. If the store already has data it is kept as it is (-Reset starts over). The seed said:'
    $seeded | ForEach-Object { Write-Host "  $_" }
    if ($As -eq '') { Write-Host 'Already signed in before? Just open the app. Otherwise run again with -As player-leo.' }
  }
  if ($As -ne '') {
    Write-Host ''
    Write-Host "A link that makes you ${As}:" -ForegroundColor Green
    Invoke-Quiet "node scripts/backend.mjs link $As --rebind" |
      ForEach-Object { Write-Host ("  $_" -replace [regex]::Escape($apiUrl), $web) }
  }

  Write-Host ''
  Write-Host "4/4 Starting the web app on $web  (READ_SCOPE: $(if ($Scope) { 'on' } else { 'unset' }))" -ForegroundColor Green
  Write-Host '    Ctrl+C stops everything.'
  Write-Host ''
  $env:API_URL = $apiUrl
  $env:VITE_PROTOTYPE = '0'
  # PORT was the API's: the web app would take it over --port.
  Remove-Item Env:PORT -ErrorAction SilentlyContinue
  Set-Location $root
  pnpm --filter '@repo/web' dev --port 3300 --strictPort
} finally {
  if ($apiProcess) { Stop-Process -Id $apiProcess.Id -Force -ErrorAction SilentlyContinue }
  if ($linksProcess) { Stop-Process -Id $linksProcess.Id -Force -ErrorAction SilentlyContinue }
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $before[$name]) }
  Set-Location $startedIn
}
