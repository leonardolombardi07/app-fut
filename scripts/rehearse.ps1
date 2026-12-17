<#
  A release rehearsed on this machine before it ships: what production runs now, then the
  candidate, on one local PGlite folder, with release.yml's own steps (db:check against
  production, the migrations on a copy first, the row upgrades, health) and what release.yml cannot
  do: accounts that sign in and write (rehearse\probe.mjs), a championship game's page read as an
  organizer and as a member (rehearse\game-pages.mjs), rows in older shapes written by production's
  own commands that the candidate's row upgrades must rewrite (rehearse\old-shapes.mjs, counted by
  the report's oldShapes), and production's build rolled back onto the migrated data. No real database is ever named: the script clears every database, Vercel, Sentry,
  storage and email variable it runs with, and refuses anything but pglite://.
  Run it for every release that changes the database (docs/operations.md, "Deploying").

    .\scripts\rehearse.ps1 -Candidate <sha>   production, then <sha> (default: this checkout's HEAD)
    .\scripts\rehearse.ps1 -Production <sha>  name production's commit instead of asking its API
    .\scripts\rehearse.ps1 -Look              stop after each step with the app open until Enter
    .\scripts\rehearse.ps1 -From release      the candidate again, on what the production step left
    .\scripts\rehearse.ps1 -Checks a,b        the release plan's read-only queries for this release
                                              (rehearse\report.mjs), before and after it
    .\scripts\rehearse.ps1 -Serve             after the run, leave API and web running
    .\scripts\rehearse.ps1 -Stop              stop what -Serve or -Show left running
    .\scripts\rehearse.ps1 -Show release      serve a step again on a copy of what it left
    .\scripts\rehearse.ps1 -To prod -Refresh  after a release ships: write the fixture again as
                                              production's build exports it (commit the change)

  Production's commit is what its API's public address reports (the commit release.yml reads),
  unless -Production names it; either must be a commit of this history and an ancestor of the
  candidate, or nothing runs. Each step's commit is checked out in a worktree of its own (-Steps),
  never in this one. What each step printed is in <Data>\logs\<step>.txt, and the folder as each
  step left it in <Data>\after-<step>. When to run it: docs/operations.md, "Deploying".

  The dress rehearsal (-Copy): the same steps and report on a Neon branch cut from production, a
  throwaway copy the owner makes by hand (docs/owner-setup.md, item 9):

    $env:REHEARSAL_DATABASE_URL = ...          see owner-setup.md: typed at a masked prompt
    .\scripts\rehearse.ps1 -Copy -Branch rehearsal/dress-2026-12-13 -Endpoint ep-...

  The address is read from that variable only: never a parameter, never written to a file, never
  printed (every line and log is masked). Before anything is written the script refuses unless:
  the address is a direct (not pooled) Neon address, or this machine; its endpoint is the one
  -Endpoint names and not production's, as recorded ahead of the run in
  scripts/rehearse/production.json (empty there = refused); no database variable already set in
  this window names the same host; the branch is called rehearsal/...; the owner types the branch
  name again; and the copy's counts are production's (the same file).
  It always starts at prod (a branch is used once: after a failure, make a new one) and keeps no
  snapshots (the branch itself is the copy). -Expect <file> replaces the counts, for a target on
  this machine only (the local proof of this mode, through a PGlite socket server).
#>
param(
  [string]$From = 'prod',
  [string]$To = '',
  [string]$Data = (Join-Path $HOME 'app-fut-rehearsal'),
  [string]$Steps = '',
  [int]$ApiPort = 3401,
  [int]$WebPort = 3400,
  [switch]$Look,
  [switch]$Serve,
  [switch]$Stop,
  # Production's engine is not known here: the plan's first query answers it. typed: the seeded
  # store is moved as docs/operations.md says; rows: it stays on store_rows (the SQL checks then
  # read empty typed tables).
  [ValidateSet('typed', 'rows')]
  [string]$Engine = 'typed',
  # Start from the bare sample data instead of rehearse\production-shape.ndjson (below).
  [switch]$Seed,
  # Serve one release as a run left it: its build on a copy of <Data>\after-<step>.
  [string]$Show = '',
  # The dress rehearsal on a copy of production (above). The rest name the copy, never its address.
  [switch]$Copy,
  [string]$Branch = '',
  [string]$Endpoint = '',
  [string]$Expect = '',
  # The release: any commit of this history that has production's commit as an ancestor.
  [string]$Candidate = 'HEAD',
  # Production's commit; empty = what its API's public address reports, as release.yml reads it.
  [string]$Production = '',
  [string]$ProductionHealth = 'https://app-fut-api.vercel.app/api/health',
  # The release plan's queries for the candidate (scripts/rehearse/report.mjs), before and after.
  [string[]]$Checks = @(),
  # Export the production step's store into the fixture, as production's build writes it.
  [switch]$Refresh
)

$ErrorActionPreference = 'Stop'
if ($Copy -and -not $PSBoundParameters.ContainsKey('Data')) { $Data = Join-Path $HOME 'app-fut-dress-rehearsal' }
<#
  Read before every variable below is cleared: the copy's address, and the hosts the window's own
  database variables name (an operator's shell may hold production's). Only hosts are kept of those.
#>
$script:targetRaw = if ($Copy) { $env:REHEARSAL_DATABASE_URL } else { $null }
$script:shellHosts = @()
foreach ($value in @($env:DATABASE_URL, $env:DATABASE_URL_UNPOOLED, $env:PGHOST)) {
  if ($value) {
    $parsed = $null
    $named = if ([Uri]::TryCreate($value, [UriKind]::Absolute, [ref]$parsed)) { $parsed.Host } else { $value }
    # A pooled address names the same compute: ep-x-pooler.<region> is ep-x.<region>.
    $script:shellHosts += ($named.ToLowerInvariant() -replace '^([^.]+)-pooler\.', '$1.')
  }
}
$root = Split-Path -Parent $PSScriptRoot
$report = Join-Path $PSScriptRoot 'rehearse\report.mjs'
$probe = Join-Path $PSScriptRoot 'rehearse\probe.mjs'
$gamePages = Join-Path $PSScriptRoot 'rehearse\game-pages.mjs'
$oldShapes = Join-Path $PSScriptRoot 'rehearse\old-shapes.mjs'
<#
  Each count of the report's oldShapes and the row upgrade that leaves it at 0. A release that adds
  such an upgrade adds its count here, in report.mjs and, when production's build can still write
  that shape, in old-shapes.mjs.
#>
$shapeUpgrades = [ordered]@{
  calls_with_array         = '20261218_application_rows'
  photos_by_player         = '20261218_photo_uploaders'
  availabilities_by_player = '20261219_availability_people'
  sessions_with_old_times  = '20261211_session_duration'
}
<#
  What production's shape looks like, as a production build exported it (`backend.mjs export`; no
  token is in it): the sample data, an organizer who signed in and claimed their profile
  (organizer@rehearsal.test, a made-up address), a member removed, a pelada started and finished,
  and two championships made through production's API with the ids the app mints (a league whose
  game ids run past 100 characters, and a knockout; rehearse\championship-shape.mjs). A later
  build imports an older export and its row upgrades bring it forward; -Refresh writes it again
  as production's build exports it.
#>
$fixture = Join-Path $PSScriptRoot 'rehearse\production-shape.ndjson'
$productionFile = Join-Path $PSScriptRoot 'rehearse\production.json'
if ($Steps -eq '') { $Steps = Join-Path $Data 'steps' }
$pglite = Join-Path $Data 'pglite'
$logs = Join-Path $Data 'logs'
$builds = Join-Path $Data 'builds'
$served = Join-Path $Data 'served.json'
$apiUrl = "http://127.0.0.1:$ApiPort"
$webUrl = "http://127.0.0.1:$WebPort"

<# Every variable that could point a step at something real. Names only; their values are never read. #>
$cleared = @(
  'DATABASE_URL', 'DATABASE_URL_UNPOOLED', 'PGHOST', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGPORT',
  'NEON_API_KEY', 'NEON_PROJECT_ID', 'VERCEL_TOKEN', 'VERCEL_AUTOMATION_BYPASS_SECRET', 'VERCEL', 'VERCEL_ENV',
  'VERCEL_GIT_COMMIT_SHA', 'SENTRY_DSN', 'SENTRY_AUTH_TOKEN', 'VITE_SENTRY_DSN', 'RESEND_API_KEY', 'RESEND_API_URL',
  'EMAIL_FROM', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'AWS_REGION', 'S3_BUCKET',
  'S3_ENDPOINT', 'SIGNALS', 'SIGNALS_URL', 'APP_URL', 'API_URL', 'ADMIN_TOKEN', 'AUTH_SECRET', 'AUTH_URL',
  'FORWARD_SECRET', 'SEED_ALLOWED', 'PORT', 'SHAPE_BASE', 'VITE_PROTOTYPE', 'FOUNDERS', 'READ_SCOPE',
  'REHEARSAL_DATABASE_URL', 'FILES_S3_BUCKET', 'FILES_S3_REGION', 'FILES_S3_ACCESS_KEY_ID',
  'FILES_S3_SECRET_ACCESS_KEY', 'FILES_S3_SESSION_TOKEN', 'FILES_S3_ENDPOINT', 'SIGNALS_KEY',
  'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SIMULATED_CHECKS', 'OPEN_BOOKINGS', 'SIGN_UP'
)
<#
  The window is left as it was found: run with `.\scripts\rehearse.ps1` the script shares the
  owner's PowerShell session, so every variable it clears or sets is put back on any exit
  (Reset-Window). A retry in the same window then finds REHEARSAL_DATABASE_URL again and no copy's
  address in DATABASE_URL.
#>
$script:setHere = @('DATABASE_URL', 'DATABASE_URL_UNPOOLED', 'ADMIN_TOKEN', 'AUTH_SECRET', 'FORWARD_SECRET',
  'AUTH_URL', 'APP_URL', 'NODE_OPTIONS', 'PORT', 'SEED_ALLOWED', 'SHAPE_BASE', 'API_URL', 'VITE_PROTOTYPE', 'SIGN_UP')
$script:window = @{}
foreach ($name in @($cleared + $script:setHere | Select-Object -Unique)) {
  $script:window[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
foreach ($name in $cleared) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }

function Reset-Window {
  foreach ($name in $script:window.Keys) {
    [Environment]::SetEnvironmentVariable($name, $script:window[$name], 'Process')
  }
}

<#
  The copy's address stays out of what runs third-party code: pnpm install (twenty lockfiles'
  install scripts), the builds and the web dev server get no database variable.
#>
function Invoke-WithoutAddress([scriptblock]$work) {
  $pooled = $env:DATABASE_URL
  $direct = $env:DATABASE_URL_UNPOOLED
  Remove-Item Env:DATABASE_URL, Env:DATABASE_URL_UNPOOLED -ErrorAction SilentlyContinue
  try { & $work } finally {
    if ($pooled) { $env:DATABASE_URL = $pooled }
    if ($direct) { $env:DATABASE_URL_UNPOOLED = $direct }
  }
}

<# What is never printed: the copy's address and its parts (filled by Get-Target). #>
$script:masks = @()

function Protect-Text([string]$text) {
  if ($null -eq $text) { return $text }
  foreach ($secret in $script:masks) { if ($secret) { $text = $text.Replace($secret, '<masked>') } }
  return $text
}

<# Every log this run wrote, masked in place: an API's own lines could name its database. #>
function Protect-Logs {
  if ($script:masks.Count -eq 0 -or -not $logs -or -not (Test-Path $logs)) { return }
  foreach ($file in Get-ChildItem -File $logs) {
    $text = [IO.File]::ReadAllText($file.FullName)
    $clean = Protect-Text $text
    if ($clean -ne $text) { [IO.File]::WriteAllText($file.FullName, $clean) }
  }
}

function Stop-With([string]$message) {
  Write-Host (Protect-Text $message) -ForegroundColor Red
  if ($script:apiProcess) { Stop-Tree $script:apiProcess.Id }
  if ($script:webProcess) { Stop-Tree $script:webProcess.Id }
  Protect-Logs
  Reset-Window
  exit 1
}

<# A native command with its output: stderr never stops the script (Windows PowerShell 5.1). #>
function Invoke-Quiet([string]$command) {
  cmd /c "$command 2>&1"
}

function Stop-Tree([int]$id) {
  if ($id -gt 0) { Invoke-Quiet "taskkill /PID $id /T /F" | Out-Null }
}

function Stop-Served {
  if (Test-Path $served) {
    $was = Get-Content -Raw $served | ConvertFrom-Json
    Stop-Tree $was.api
    Stop-Tree $was.web
    Remove-Item $served
  }
}

if ($Stop) { Stop-Served; Write-Host 'Stopped.'; Reset-Window; exit 0 }
Stop-Served

foreach ($port in $ApiPort, $WebPort) {
  if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    Stop-With "Port $port is in use: stop what is running there first."
  }
}

<#
  The copy, checked before anything else runs: every rule here only refuses. Each one alone would
  stop a slip (the wrong string pasted, production's endpoint read off the wrong page, a window
  that still holds production's variables); a copy that passes them all is then compared with
  production's counts before the first write, which also stops a branch that is stale or not
  production's.
#>
function Get-Target {
  $raw = $script:targetRaw
  if (-not $raw) { Stop-With 'Set REHEARSAL_DATABASE_URL in this window first, at a masked prompt (docs/owner-setup.md, item 9).' }
  $uri = $null
  if (-not [Uri]::TryCreate($raw.Trim(), [UriKind]::Absolute, [ref]$uri)) { Stop-With 'REHEARSAL_DATABASE_URL is not an address.' }
  $user, $password = ($uri.UserInfo -split ':', 2)
  $script:masks = @($raw, $raw.Trim(), $uri.AbsoluteUri, $uri.UserInfo, $password, [Uri]::UnescapeDataString([string]$password)) |
    Where-Object { $_ -and $_.Length -ge 4 } | Sort-Object Length -Descending
  if ($uri.Scheme -notin @('postgres', 'postgresql')) { Stop-With 'REHEARSAL_DATABASE_URL must be a postgres:// or postgresql:// address.' }
  $hostName = $uri.Host.ToLowerInvariant()
  $local = $hostName -in @('127.0.0.1', 'localhost', '::1', '[::1]')
  if (-not $local -and -not $hostName.EndsWith('.neon.tech')) {
    Stop-With 'Refusing: the copy must be a Neon branch (a *.neon.tech address) or a server on this machine.'
  }
  if ($hostName -match '-pooler\.') { Stop-With 'Refusing: use the branch''s direct address ("Connection pooling" off in Neon''s Connect dialog). Migrations never run through the pooler.' }
  if ($script:shellHosts -contains $hostName) { Stop-With 'Refusing: a database variable already set in this window names the same host. Open a new window.' }
  if ($local) {
    if ($Branch -eq '') { Stop-With 'Name the copy with -Branch, even on this machine.' }
  } else {
    if ($Expect -ne '') { Stop-With 'Refusing: -Expect is only for a copy on this machine. A Neon branch is compared with production.json.' }
    if ($Branch -notmatch '^rehearsal/[a-z0-9][a-z0-9._-]*$') { Stop-With 'Refusing: -Branch must be the copy''s Neon branch name, rehearsal/<something> (lowercase).' }
    $label = $hostName.Split('.')[0]
    $wanted = $Endpoint.ToLowerInvariant()
    # Production's endpoint is recorded ahead of the run, in a reviewed commit, never read in the
    # same moment as the copy's: one misread of Neon's console cannot pass both.
    $recorded = (Get-Content -Raw $productionFile | ConvertFrom-Json).productionEndpoint
    $production = ([string]$recorded).ToLowerInvariant() -replace '-pooler$', ''
    if ($production -notmatch '^ep-[a-z0-9-]+$') {
      Stop-With 'Refusing: production''s endpoint is not recorded in scripts/rehearse/production.json (docs/owner-setup.md, item 9).'
    }
    if ($wanted -notmatch '^ep-[a-z0-9-]+$') { Stop-With 'Refusing: pass -Endpoint, the copy''s compute endpoint (ep-...), read in Neon''s console.' }
    if ($label -eq $production -or $wanted -eq $production) { Stop-With 'Refusing: that is production''s endpoint.' }
    if ($label -ne $wanted) { Stop-With "Refusing: the address is not on the endpoint -Endpoint names ($wanted)." }
  }
  # Neon's connection string may carry channel_binding, which the postgres package would send to
  # the server as a setting; TLS stays required.
  $query = @($uri.Query.TrimStart('?') -split '&' | Where-Object { $_ -and $_ -notmatch '^channel_binding=' })
  if (-not $local -and -not ($query -match '^sslmode=')) { $query += 'sslmode=require' }
  # Rebuilt as text, so the password keeps the escaping it came with.
  $clean = $raw.Trim().Split('?')[0]
  if ($query.Count -gt 0) { $clean += '?' + ($query -join '&') }
  $script:masks = @($script:masks + $clean) | Sort-Object Length -Descending
  return @{ Url = $clean; Host = $hostName; Local = $local }
}

if ($Copy) {
  if ($From -ne 'prod' -or $Show -ne '') { Stop-With 'Refusing: -Copy always runs from prod (a branch is used once; after a failure, make a new one).' }
  if ($Serve) { Stop-With 'Refusing: -Serve leaves the copy open after the run; use -Look to see each release.' }
  if ($Seed -or $Engine -ne 'typed') { Stop-With 'Refusing: -Copy runs on production''s own data and engine (typed): no -Seed, no -Engine.' }
  $script:target = Get-Target
  $where = if ($script:target.Local) { 'this machine' } else { "endpoint $Endpoint" }
  Write-Host ''
  Write-Host "The dress rehearsal migrates and rewrites rows on the copy $Branch ($where)." -ForegroundColor Yellow
  Write-Host 'Nothing else is touched. Production must not be this branch.' -ForegroundColor Yellow
  $typed = Read-Host 'Type the branch name to go on'
  if ($typed -cne $Branch) { Stop-With 'Not confirmed: nothing was done.' }
}

<# A full commit of this history, or a stop naming what was asked. #>
function Resolve-Commit([string]$name, [string]$what) {
  # Not through cmd, where ^ is an escape character; --quiet keeps stderr empty.
  $said = @(& git -C $root rev-parse --verify --quiet "$name^{commit}")
  $full = if ($said.Count -eq 1) { [string]$said[0] } else { '' }
  if ($LASTEXITCODE -ne 0 -or $full -notmatch '^[0-9a-f]{40}$') { Stop-With "$what '$name' is not a commit of this history (git fetch?)." }
  return $full
}

<#
  What production runs: the commit its API's public address reports, as release.yml's "What
  production runs now" reads it (a few tries, twelve hex characters or more), unless -Production
  names it. Unknown is a stop: a written-in commit goes stale with the next release.
#>
function Get-Production {
  if ($Production -ne '') { return (Resolve-Commit $Production 'Production') }
  $reported = ''
  foreach ($try in 1..3) {
    try {
      $said = Invoke-RestMethod -Uri $ProductionHealth -TimeoutSec 20 -UseBasicParsing
      if ([string]$said.commit -match '^[0-9a-f]{7,40}$') { $reported = [string]$said.commit; break }
    } catch { }
    if ($try -lt 3) { Start-Sleep -Seconds 5 }
  }
  if ($reported -eq '') { Stop-With "What production runs is unknown: $ProductionHealth gave no commit. Name it with -Production <sha>." }
  Write-Host "Production reports $reported ($ProductionHealth)."
  return (Resolve-Commit $reported 'Production''s reported commit')
}

$productionSha = Get-Production
$candidateSha = Resolve-Commit $Candidate 'The candidate'
<#
  The steps: production's build with the fixture (Seed), then the candidate with every migration and
  row upgrade it adds, the accounts' probe, the game pages and production's build rolled back onto
  what it left. Checks: the plan's queries (scripts/rehearse/report.mjs), before and after.
#>
$releases = @(
  @{ Id = 'prod'; Commit = $productionSha; Seed = $true },
  @{ Id = 'release'; Commit = $candidateSha; Probe = $true; GamePages = $true; Rollback = $true; Checks = $Checks }
)
$ids = $releases | ForEach-Object { $_.Id }
if ($Show -ne '') { $From = $Show; $To = $Show }
if ($To -eq '') { $To = $ids[-1] }
$first = [array]::IndexOf($ids, $From)
$last = [array]::IndexOf($ids, $To)
if ($first -lt 0 -or $last -lt $first) { Stop-With "No steps from '$From' to '$To'. The steps: $($ids -join ', ')" }
if ($first -gt 0 -and -not (Test-Path $pglite)) { Stop-With "No data in $pglite yet: run from 'prod' first." }
# The production step's commit, kept with its data: a later step runs only on what it left.
$madeBy = Join-Path $Data 'prod-commit.txt'
if ($first -gt 0 -and -not $Copy -and $Show -ne 'prod') {
  $had = if (Test-Path $madeBy) { (Get-Content -Raw $madeBy).Trim() } else { '' }
  if ($had -ne $productionSha) { Stop-With "The data in $Data was left by production at '$had', not ${productionSha}: run from 'prod' again." }
}
if ($Refresh -and ($Copy -or $Seed -or $first -gt 0 -or $Show -ne '')) { Stop-With 'Refusing: -Refresh writes the fixture from a run that starts at prod and imports it (no -Copy, -Seed, -From or -Show).' }
if ($last -ge [array]::IndexOf($ids, 'release')) {
  if ($candidateSha -eq $productionSha) { Stop-With "The candidate is what production runs ($productionSha): nothing to rehearse. -To prod runs production's step alone." }
  Invoke-Quiet "git -C `"$root`" merge-base --is-ancestor $productionSha $candidateSha" | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-With "Production's commit $productionSha is not an ancestor of the candidate $candidateSha." }
  # What a release changes in the database, as release.yml sees it: migrations, row upgrades, the row shape.
  $changes = Invoke-Quiet "git -C `"$root`" diff --name-only $productionSha $candidateSha -- apps/api/migrations apps/api/src/upgrades.ts"
  $shapes = Invoke-Quiet "git -C `"$root`" diff -U0 $productionSha $candidateSha -- apps/api/src/store.ts" | Where-Object { $_ -match '^[-+]export const rowShape' }
  Write-Host "Production $productionSha, candidate $candidateSha."
  if (@($changes).Count -eq 0 -and @($shapes).Count -eq 0) { Write-Host 'The candidate adds no migration, row upgrade or row shape.' }
  foreach ($line in @($changes) + @($shapes)) { if ($line) { Write-Host "  changes the database: $line" } }
}

New-Item -ItemType Directory -Force $Data, $logs, $builds | Out-Null
# The accounts the probes sign in, kept for the probes after them in this run only.
$probeSessions = Join-Path $Data 'probe-sessions.json'
if (Test-Path $probeSessions) { Remove-Item -Force $probeSessions }
if (-not $Copy -and $Show -eq '' -and $first -eq 0 -and (Test-Path $pglite)) { Remove-Item -Recurse -Force $pglite }

if (-not (Test-Path (Join-Path $Steps '.git'))) {
  Invoke-Quiet "git -C `"$root`" worktree add --detach `"$Steps`" $productionSha" | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-With "Could not make the worktree $Steps." }
}
$api = Join-Path $Steps 'apps\api'

$secretsFile = Join-Path $Data 'secrets.json'
if (-not (Test-Path $secretsFile)) {
  @{
    admin   = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    auth    = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    forward = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
  } | ConvertTo-Json | Out-File -Encoding ascii $secretsFile
}
$secrets = Get-Content -Raw $secretsFile | ConvertFrom-Json

if ($Copy) {
  # One direct connection for both: migrations need it, and the API works on it too.
  $env:DATABASE_URL = $script:target.Url
  $env:DATABASE_URL_UNPOOLED = $script:target.Url
} else {
  $env:DATABASE_URL = 'pglite://' + ($pglite -replace '\\', '/')
}
$env:ADMIN_TOKEN = $secrets.admin
$env:AUTH_SECRET = $secrets.auth
$env:FORWARD_SECRET = $secrets.forward
$env:AUTH_URL = $webUrl
$env:APP_URL = $apiUrl
# Unset, sign-up would be by invitation (apps/api/src/invite.ts); the page check makes a profile by name.
$env:SIGN_UP = 'open'
$env:NODE_OPTIONS = '--max-old-space-size=6144'
if (-not $Copy -and -not $env:DATABASE_URL.StartsWith('pglite://')) { Stop-With 'Refusing: DATABASE_URL is not a local PGlite folder.' }

$script:apiProcess = $null
$script:webProcess = $null
$script:log = $null
$script:step = ''
$script:failures = @()

function Write-Step([string]$text) {
  $text = Protect-Text $text
  Write-Host $text
  Add-Content -Path $script:log -Value $text -Encoding ascii
}

function Write-Lines([string[]]$lines) {
  foreach ($line in $lines) { Write-Step "    $line" }
}

function Test-That([bool]$ok, [string]$what) {
  if ($ok) { Write-Step "  PASS $what" }
  else {
    Write-Step "  FAIL $what"
    $script:failures += "$($script:step): $what"
  }
}

function Set-Release($release) {
  Invoke-Quiet "git -C `"$Steps`" checkout --detach -q --force $($release.Commit)" | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-With "Could not check out $($release.Commit)." }
  return (Invoke-Quiet "git -C `"$Steps`" rev-parse HEAD") | Select-Object -First 1
}

function Install-IfNeeded { Invoke-WithoutAddress { Install-Now } }

function Install-Now {
  $hash = (Get-FileHash (Join-Path $Steps 'pnpm-lock.yaml')).Hash
  $mark = Join-Path $Data 'installed.txt'
  $had = if (Test-Path $mark) { (Get-Content -Raw $mark).Trim() } else { '' }
  if (($had -ne $hash) -or -not (Test-Path (Join-Path $api 'node_modules'))) {
    Write-Step '  installing (the lockfile changed)...'
    Push-Location $Steps
    Invoke-Quiet 'pnpm install --frozen-lockfile' | Out-Null
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { Stop-With 'pnpm install failed in the steps worktree.' }
    Set-Content -Path $mark -Value $hash -Encoding ascii
  }
}

function Build-Api([string]$id) { Invoke-WithoutAddress { Build-Now $id } }

function Build-Now([string]$id) {
  $dist = Join-Path $api 'dist'
  if (Test-Path $dist) { Remove-Item -Recurse -Force $dist }
  Push-Location $api
  $out = Invoke-Quiet 'pnpm build:development'
  $code = $LASTEXITCODE
  Pop-Location
  if ($code -ne 0) { Write-Lines $out; Stop-With 'The API build failed.' }
  $keep = Join-Path $builds $id
  if (Test-Path $keep) { Remove-Item -Recurse -Force $keep }
  Copy-Item -Recurse $dist $keep
}

<#
  release.yml builds the web app with NITRO_PRESET=vercel and VITE_PROTOTYPE=0 and scans it for the
  prototype before anything is migrated; the candidate's own scripts/release-build.mjs does the
  same here, so a leftover stops the rehearsal rather than the release. A candidate older than the
  script has none to run.
#>
function Test-ReleaseBuild { Invoke-WithoutAddress { Test-ReleaseBuildNow } }

function Test-ReleaseBuildNow {
  $script = Join-Path $Steps 'scripts\release-build.mjs'
  if (-not (Test-Path $script)) { Write-Step '  release build: the candidate has no scripts\release-build.mjs'; return }
  Write-Step '  the web app built as the release builds it, and scanned'
  Push-Location $Steps
  $out = Invoke-Quiet "node `"$script`""
  $code = $LASTEXITCODE
  Pop-Location
  if ($code -ne 0) { Write-Lines ($out | Select-Object -Last 20); Stop-With 'The release build failed or holds something of the prototype (release.yml would stop there).' }
}

<#
  migrate.mjs status prints one JSON line (migrate.status) with the lists pending, changed and
  unknown. Its text always holds the word "pending", so the line is read, not searched. $null when
  no such line could be read.
#>
function Get-MigrateStatus([string[]]$lines) {
  foreach ($line in $lines) {
    if ($line -match '"event":"migrate\.status"') { return ($line | ConvertFrom-Json) }
  }
  return $null
}

function Show-Report([string]$when, [string[]]$checks, [string]$expected = '') {
  Write-Step "  $when"
  # The copy is named by its variable, so its address is never on a command line.
  $source = if ($Copy) { 'env:DATABASE_URL_UNPOOLED' } else { $pglite }
  $compare = if ($expected) { "--expect `"$expected`"" } else { '' }
  $lines = Invoke-Quiet "node `"$report`" `"$source`" `"$api`" $compare $((@($checks) + 'oldShapes') -join ' ')"
  Write-Lines $lines
  return $lines
}

function Get-Row([string[]]$lines, [string]$query) {
  foreach ($line in $lines) {
    if ($line -match ('^\{"query":"' + $query + '"')) { return ($line | ConvertFrom-Json) }
  }
  return $null
}

function Start-Api([string]$dist, [string]$name, [switch]$Seed) {
  $env:PORT = "$ApiPort"
  if ($Seed) { $env:SEED_ALLOWED = '1' } else { Remove-Item Env:SEED_ALLOWED -ErrorAction SilentlyContinue }
  $out = Join-Path $logs "$name.api.log"
  $script:apiProcess = Start-Process node -PassThru -WindowStyle Hidden -WorkingDirectory $api `
    -ArgumentList "$dist/node.mjs" -RedirectStandardOutput $out -RedirectStandardError (Join-Path $logs "$name.api.err.log")
  Remove-Item Env:PORT
  foreach ($try in 1..60) {
    Start-Sleep -Milliseconds 500
    Push-Location $api
    $said = Invoke-Quiet 'node scripts/backend.mjs health'
    Pop-Location
    if (($said -join ' ') -match 'status') { return $said }
  }
  Stop-With "The API did not answer on $ApiPort (logs in $logs)."
}

function Stop-Api {
  if ($script:apiProcess) { Stop-Tree $script:apiProcess.Id; $script:apiProcess = $null; Start-Sleep -Seconds 1 }
}

function Start-Web { Invoke-WithoutAddress { Start-WebNow } }

function Start-WebNow {
  $env:API_URL = $apiUrl
  $env:VITE_PROTOTYPE = '0'
  $script:webProcess = Start-Process cmd -PassThru -WindowStyle Hidden -WorkingDirectory $Steps `
    -ArgumentList '/c', "pnpm --filter @repo/web dev --host 127.0.0.1 --port $WebPort --strictPort > `"$(Join-Path $logs 'web.log')`" 2>&1"
  Remove-Item Env:API_URL, Env:VITE_PROTOTYPE
}

function Invoke-Backend([string]$arguments) {
  Push-Location $api
  $said = Invoke-Quiet "node scripts/backend.mjs $arguments"
  $code = $LASTEXITCODE
  Pop-Location
  Write-Lines $said
  return $code
}

function Invoke-InApi([string]$command) {
  Push-Location $api
  $said = Invoke-Quiet $command
  $script:code = $LASTEXITCODE
  Pop-Location
  return $said
}

<# What a championship game's page asks, as the organizer and as a member: PGlite runs only. #>
function Invoke-GamePages([string]$name) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  $said = Invoke-Quiet "node `"$gamePages`" `"$apiUrl`" `"$webUrl`" `"$(Join-Path $logs "$name.api.log")`" `"$fixture`" `"$probeSessions`""
  $code = $LASTEXITCODE
  Write-Lines $said
  Write-Step "  game pages asked in $([int]$clock.Elapsed.TotalSeconds) s"
  return $code
}

<# An account's own journey on the API now running (`$name` names its log): PGlite runs only. #>
function Invoke-Probe([string]$name) {
  $said = Invoke-Quiet "node `"$probe`" `"$apiUrl`" `"$webUrl`" `"$(Join-Path $logs "$name.api.log")`" $name `"$probeSessions`""
  $code = $LASTEXITCODE
  Write-Lines $said
  return $code
}

<# Rows in older shapes through the build now running (rehearse\old-shapes.mjs): PGlite runs only. #>
function Invoke-OldShapes([string]$name) {
  $said = Invoke-Quiet "node `"$oldShapes`" `"$apiUrl`" `"$webUrl`" `"$(Join-Path $logs "$name.api.log")`" `"$probeSessions`" `"$fixture`""
  $code = $LASTEXITCODE
  Write-Lines $said
  return $code
}

<#
  Each row upgrade this step ran left no row of its kind; one production had already run left none
  either. An upgrade that found no row of its kind is named NOT PROVEN: nothing showed it rewrites.
#>
function Test-OldShapes($before, $after) {
  $was = Get-Row $before 'oldShapes'
  $now = Get-Row $after 'oldShapes'
  if (-not $was -or -not $now -or -not $was.rows -or -not $now.rows) {
    Test-That $false 'the old-shape counts were read before and after'
    return
  }
  $ran = @((Get-Row $before 'upgrades').rows | ForEach-Object { $_.name })
  $done = @((Get-Row $after 'upgrades').rows | ForEach-Object { $_.name })
  foreach ($count in $shapeUpgrades.Keys) {
    $upgrade = $shapeUpgrades[$count]
    $left = $now.rows[0].$count
    $found = $was.rows[0].$count
    if ($done -notcontains $upgrade) {
      Write-Step "  $count`: $left (its upgrade, $upgrade, is not in this release)"
    } elseif ($ran -contains $upgrade) {
      Test-That ($left -eq 0) "$count is 0: $upgrade ran in an earlier release and nothing wrote the old shape since"
    } else {
      if ($found -eq 0) { Write-Step "  NOT PROVEN $upgrade`: there was no row of its kind for it to rewrite" }
      Test-That ($left -eq 0) "$upgrade rewrote every row of its kind ($found before, $left after)"
    }
  }
}

<# The previous release's API on the data: a rollback, or production before the release. #>
function Start-Previous($release, [string]$name) {
  $back = Join-Path $api 'dist-previous'
  if (Test-Path $back) { Remove-Item -Recurse -Force $back }
  Copy-Item -Recurse (Join-Path $builds $release.Id) $back
  return (Start-Api 'dist-previous' $name)
}

function Stop-Previous {
  Stop-Api
  Remove-Item -Recurse -Force (Join-Path $api 'dist-previous')
}

if ($Show -ne '') {
  $snapshot = Join-Path $Data "after-$Show"
  if (-not (Test-Path $snapshot)) { Stop-With "No $snapshot yet: run that release first." }
  $script:log = Join-Path $logs "show-$Show.txt"
  Set-Content -Path $script:log -Value '' -Encoding ascii
  $null = Set-Release $releases[$first]
  Install-IfNeeded
  Build-Api $Show
  # Not $copy: PowerShell names ignore case, and -Copy is a switch.
  $shown = Join-Path $Data 'show'
  if (Test-Path $shown) { Remove-Item -Recurse -Force $shown }
  Copy-Item -Recurse $snapshot $shown
  $env:DATABASE_URL = 'pglite://' + ($shown -replace '\\', '/')
  $null = Start-Api 'dist' "show-$Show"
  Start-Web
  @{ api = $script:apiProcess.Id; web = $script:webProcess.Id } | ConvertTo-Json | Out-File -Encoding ascii $served
  Write-Host "Showing $Show on a copy: $webUrl (API $apiUrl). Stop with -Stop." -ForegroundColor Green
  Reset-Window
  exit 0
}

$previous = if ($first -gt 0) { $releases[$first - 1] } else { $null }
<#
  Whatever ends the run (a refusal, an error, Ctrl+C at a -Look prompt), the copy is left with no
  process of ours on it and every log masked. -Serve keeps its two processes by design.
#>
try {
for ($index = $first; $index -le $last; $index++) {
  $release = $releases[$index]
  $script:step = $release.Id
  $script:log = Join-Path $logs "$($release.Id).txt"
  Set-Content -Path $script:log -Value '' -Encoding ascii
  $checks = if ($release.Checks) { $release.Checks } else { @() }

  $sha = Set-Release $release
  Write-Step "== $($release.Id): $sha"
  $release.Sha = $sha
  Install-IfNeeded
  Build-Api $release.Id
  if ($release.Id -ne 'prod') { Test-ReleaseBuild }

  if ($Copy -and $release.Seed) {
    # Before the first write: the copy must be production as the plan last read it, with every
    # migration production's build knows already applied.
    $counts = if ($Expect) { (Resolve-Path $Expect).Path } else { $productionFile }
    $before = Show-Report 'before: the copy against production''s counts' $checks $counts
    $verdict = Get-Row $before 'expect'
    if (-not $verdict) { Stop-With 'The copy''s counts could not be read: nothing was written.' }
    $mismatches = @($verdict.mismatches)
    foreach ($miss in $mismatches) { Write-Step "  MISMATCH $($miss.key): production had $($miss.expected), the copy has $($miss.found)" }
    if ($mismatches.Count -gt 0) {
      Stop-With "Stopped before any write: the copy is not production as read on $($verdict.read). Read production's counts again (scripts/rehearse/production.json says how), or make a fresh branch."
    }
    Write-Step "  PASS the copy has production's counts as read on $($verdict.read)"
    $status = Invoke-InApi 'node scripts/migrate.mjs status'
    Write-Lines $status
    $known = Get-MigrateStatus $status
    if ($script:code -ne 0 -or -not $known -or @($known.pending).Count -gt 0 -or @($known.changed).Count -gt 0 -or @($known.unknown).Count -gt 0) {
      Stop-With 'Stopped before any write: the copy lacks migrations production''s build has applied, or they could not be read.'
    }
  }

  if ($previous) {
    # release.yml's check of migrations and row shape against what production runs.
    $base = $previous.Commit
    $env:SHAPE_BASE = $base
    $said = Invoke-InApi 'pnpm db:check'
    Remove-Item Env:SHAPE_BASE
    Write-Step "  db:check against $base"
    Write-Lines ($said | Select-Object -Last 4)
    Test-That ($script:code -eq 0) "db:check with SHAPE_BASE=$base"
    $shapesBefore = Show-Report 'before' $checks
  } else { $shapesBefore = $null }

  # The workflow's "Rehearse on it": migrations production lacks run on a copy first.
  $status = Invoke-InApi 'node scripts/migrate.mjs status'
  $lacking = Get-MigrateStatus $status
  if ($Copy -and $previous -and $lacking -and @($lacking.pending).Count -gt 0) {
    # The branch is itself the copy; release.yml rehearses on its own one-day branch.
    Write-Step '  migrations: not rehearsed on a second copy (the branch is the copy)'
  } elseif (-not $Copy -and $previous -and (-not $lacking -or @($lacking.pending).Count -gt 0)) {
    $spare = Join-Path $Data 'rehearsal-copy'
    if (Test-Path $spare) { Remove-Item -Recurse -Force $spare }
    Copy-Item -Recurse $pglite $spare
    $real = $env:DATABASE_URL
    $env:DATABASE_URL = 'pglite://' + ($spare -replace '\\', '/')
    $said = Invoke-InApi 'node scripts/migrate.mjs'
    $env:DATABASE_URL = $real
    Remove-Item -Recurse -Force $spare
    Write-Step '  migrations rehearsed on a copy'
    Write-Lines $said
    Test-That ($script:code -eq 0) 'the migrations pass on a copy'
  }

  if (-not ($Copy -and $release.Seed)) {
    $said = Invoke-InApi 'node scripts/migrate.mjs'
    Write-Step '  migrate'
    Write-Lines $said
    Test-That ($script:code -eq 0) 'migrate'
  }

  $null = Start-Api 'dist' $release.Id -Seed:([bool]$release.Seed -and -not $Copy)
  # The fixture before the upgrades: a build later than the one that exported it brings it forward.
  if ($release.Seed -and -not $Copy) {
    if ($Seed) {
      Write-Step '  seed'
      $null = Invoke-Backend 'seed'
    } else {
      Write-Step '  import the production-shaped fixture'
      Test-That ((Invoke-Backend "import `"$fixture`"") -eq 0) 'import'
    }
    if ($Engine -eq 'typed') {
      Write-Step '  move to the typed store, then verify'
      Test-That ((Invoke-Backend 'move') -eq 0) 'move'
      Test-That ((Invoke-Backend 'verify') -eq 0) 'verify'
    }
  }
  $said = Invoke-InApi 'node scripts/migrate.mjs upgrade'
  Write-Step '  row upgrades'
  Write-Lines $said
  Test-That ($script:code -eq 0) 'the row upgrades'

  Write-Step '  health'
  Test-That ((Invoke-Backend "health --expect current --commit $sha") -eq 0) "health says current, this build, nothing pending, writable"
  if ($Refresh -and $release.Seed) {
    # Before any probe writes: the fixture holds no account or command of a rehearsal's own.
    Write-Step "  the fixture written again by $sha's export"
    Test-That ((Invoke-Backend "export --out `"$fixture`"") -eq 0) 'export into the fixture'
  }
  if ($release.Seed -and -not $Copy -and -not $Seed) {
    # After the fixture is exported: it holds no row of a rehearsal's own.
    Write-Step '  rows in older shapes, through this build''s own commands'
    Test-That ((Invoke-OldShapes $release.Id) -eq 0) 'the old-shape rows are written'
  }
  if ($release.Probe -and -not $Copy) {
    Write-Step '  an account signs in, writes, and someone new signs up'
    Test-That ((Invoke-Probe $release.Id) -eq 0) 'accounts work on the release'
  }
  if ($release.GamePages -and -not $Copy) {
    Write-Step '  a championship game''s page, as the organizer and as a member'
    Test-That ((Invoke-GamePages $release.Id) -eq 0) 'every game page''s reads answer'
  }

  if ($Look) {
    Start-Web
    Write-Host ''
    Write-Host "Release $($release.Id) is up: $webUrl (API $apiUrl). Sign-in links appear in $(Join-Path $logs "$($release.Id).api.log")." -ForegroundColor Green
    Read-Host 'Look at the screens the plan names, then press Enter for the next release'
    Stop-Tree $script:webProcess.Id
    $script:webProcess = $null
  }
  Stop-Api

  $after = Show-Report 'after' $checks
  Test-That (@((Get-Row $after 'invalid').rows).Count -eq 0) 'no invalid index'
  if ($shapesBefore) { Test-OldShapes $shapesBefore $after }

  # Rolling back: production's API on what the release left, as a Vercel rollback would leave it:
  # it must serve (`ahead` when the release migrated) and take writes.
  if ($previous -and $release.Rollback) {
    Write-Step "  rolled back to $($previous.Id): its API on this data says"
    $said = Start-Previous $previous "$($release.Id)-rollback"
    Write-Lines $said
    $health = $null
    foreach ($line in $said) { if ($line -match '^\d+ (\{.*\})$') { $health = $Matches[1] | ConvertFrom-Json } }
    Test-That ($health -and $health.status -in @('current', 'ahead') -and $health.rows.writable -eq $true) "$($previous.Id) rolled back onto this data serves and is writable"
    if ($release.Probe -and -not $Copy) {
      Test-That ((Invoke-Probe "$($release.Id)-rollback") -eq 0) "accounts work on $($previous.Id) rolled back onto this data"
    }
    Stop-Previous
  }

  if (-not $Copy -and $release.Seed) { Set-Content -Path $madeBy -Value $sha -Encoding ascii }
  if (-not $Copy) {
    $snapshot = Join-Path $Data "after-$($release.Id)"
    if (Test-Path $snapshot) { Remove-Item -Recurse -Force $snapshot }
    Copy-Item -Recurse $pglite $snapshot
  }
  $previous = $release
}

if ($Serve) {
  $null = Start-Api 'dist' "$($releases[$last].Id)-served"
  Start-Web
  @{ api = $script:apiProcess.Id; web = $script:webProcess.Id } | ConvertTo-Json | Out-File -Encoding ascii $served
  Write-Host "Serving $($releases[$last].Id): $webUrl (API $apiUrl). Stop with -Stop." -ForegroundColor Green
}

} finally {
  if (-not $Serve) {
    if ($script:webProcess) { Stop-Tree $script:webProcess.Id }
    if ($script:apiProcess) { Stop-Tree $script:apiProcess.Id }
  }
  Protect-Logs
  Reset-Window
}
if ($Copy) { Write-Host "The logs in $logs and any export there hold the copy's data: delete $Data when done." -ForegroundColor Yellow }
Write-Host ''
if ($script:failures.Count -eq 0) { Write-Host 'Every check passed.' -ForegroundColor Green }
else {
  Write-Host 'Failed:' -ForegroundColor Red
  $script:failures | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  exit 1
}
