<#
  The release plan (docs/release-plan.md) rehearsed on this machine: what production runs today,
  then every release in order, each with its own migrations and row upgrades, on one local
  PGlite folder. No real database is ever named: the script clears every database, Vercel,
  Sentry, storage and email variable it runs with, and refuses anything but pglite://.

    .\scripts\rehearse.ps1                     everything, from a fresh copy of production's shape
    .\scripts\rehearse.ps1 -Look               the same, stopping after each release with the app
                                               open (API and web) until Enter is pressed
    .\scripts\rehearse.ps1 -From r09 -To r09   one release, on the data the earlier ones left
    .\scripts\rehearse.ps1 -Serve              after the last release run, leave API and web running
    .\scripts\rehearse.ps1 -Stop               stop what -Serve or -Show left running
    .\scripts\rehearse.ps1 -Show r09           serve release 9 again on a copy of what it left

  The steps are the table below; each names a commit of this repository, which is checked out in
  a worktree of its own (-Steps), never in this one. What each step printed is in
  <Data>\logs\<step>.txt, and the folder as each step left it in <Data>\after-<step> (the local
  stand-in for the pre-release Neon branch). The notes are docs/design/notes/w25-release-rehearsal.md.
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
  [string]$Show = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$report = Join-Path $PSScriptRoot 'rehearse\report.mjs'
<#
  What production's shape looks like, as production's own build exported it: the sample data, an
  organizer who signed in and claimed their profile (organizer@rehearsal.test, a made-up address),
  a member removed, and a pelada started and finished (its old start and end times, its open poll),
  so every early row upgrade has something to change. Made with -Seed and the app, then
  `backend.mjs export`; no token is in it.
#>
$fixture = Join-Path $PSScriptRoot 'rehearse\production-shape.ndjson'
if ($Steps -eq '') { $Steps = Join-Path $Data 'steps' }
$pglite = Join-Path $Data 'pglite'
$logs = Join-Path $Data 'logs'
$builds = Join-Path $Data 'builds'
$served = Join-Path $Data 'served.json'
$apiUrl = "http://127.0.0.1:$ApiPort"
$webUrl = "http://127.0.0.1:$WebPort"

<#
  The releases, in the plan's order. Commit: what is built. Build: a commit and one to cherry-pick
  on it (release 11). Upgrades: the row upgrades the step must leave applied. Shape: what
  store_meta.shape must read after it, where the plan says. Checks: the plan's queries for it
  (scripts/rehearse/report.mjs), run before and after. Seed: the sample data, at the start only.
#>
$releases = @(
  @{ Id = 'prod'; Commit = '73e808bf'; Seed = $true; Checks = @('billing', 'identity', 'removed', 'times', 'polls', 'accountsOld', 'memberships', 'shared') },
  @{ Id = 'r01'; Commit = 'b0a71de2'; Upgrades = @('20261209_billing_unset'); Shape = 4; Checks = @('billing') },
  @{ Id = 'r02'; Commit = 'd63095cf' },
  @{ Id = 'r03'; Commit = '27a13bd3'; Upgrades = @('20261210_identity_unverified'); Checks = @('identity'); Simulated = $true },
  @{ Id = 'r04'; Commit = '34a8ac39' },
  @{ Id = 'r05'; Commit = 'f2281164'; Shape = 6; Checks = @('removed') },
  @{ Id = 'r06'; Commit = 'b05445ef'; Checks = @('claims') },
  @{ Id = 'r07'; Commit = '45a8638c'; Checks = @('p1') },
  @{ Id = 'r08'; Commit = 'e1f21579'; Shape = 6 },
  @{ Id = 'r09'; Commit = '382c0252'; Upgrades = @('20261211_person_player'); Shape = 7; Checks = @('groups', 'shared', 'accounts', 'people', 'noGroup') },
  @{ Id = 'r10'; Commit = '45d29759'; Upgrades = @('20261211_person_player_second'); Checks = @('memberships', 'accounts', 'people', 'noGroup') },
  @{ Id = 'r11'; Build = @('45d29759', 'e730bfdc') },
  @{ Id = 'r12'; Commit = '01380c09'; Upgrades = @('20261211_session_duration'); Shape = 8; Checks = @('times') },
  @{ Id = 'r13'; Commit = 'fc2db3a3' },
  @{ Id = 'r14'; Commit = 'b57d5e0e' },
  @{ Id = 'r15'; Commit = '58389ef4'; Checks = @('subjects', 'subjectsMeta') },
  @{ Id = 'r16'; Commit = 'e6678ee5'; Upgrades = @('20261211_polls_closed'); Checks = @('polls') },
  @{ Id = 'B'; Commit = '7cc7d10b'; Checks = @('closesAt') },
  @{ Id = 'r17'; Commit = '9c2c5808'; Upgrades = @('20261211_stored_overall'); Checks = @('overall') },
  @{ Id = 'r17z'; Commit = '89872cf9'; Upgrades = @('20261211_group_time_zone'); Checks = @('zone') },
  @{ Id = 'r18'; Commit = '1b99b29d'; Upgrades = @('20261212_person_player_settled'); Checks = @('p3bBefore', 'p3bAfter', 'accounts') }
)

<# Every variable that could point a step at something real. Names only; their values are never read. #>
$cleared = @(
  'DATABASE_URL', 'DATABASE_URL_UNPOOLED', 'PGHOST', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGPORT',
  'NEON_API_KEY', 'NEON_PROJECT_ID', 'VERCEL_TOKEN', 'VERCEL_AUTOMATION_BYPASS_SECRET', 'VERCEL', 'VERCEL_ENV',
  'VERCEL_GIT_COMMIT_SHA', 'SENTRY_DSN', 'SENTRY_AUTH_TOKEN', 'VITE_SENTRY_DSN', 'RESEND_API_KEY', 'RESEND_API_URL',
  'EMAIL_FROM', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'AWS_REGION', 'S3_BUCKET',
  'S3_ENDPOINT', 'SIGNALS', 'SIGNALS_URL', 'APP_URL', 'API_URL', 'ADMIN_TOKEN', 'AUTH_SECRET', 'AUTH_URL',
  'FORWARD_SECRET', 'SEED_ALLOWED', 'PORT', 'SHAPE_BASE', 'VITE_PROTOTYPE', 'FOUNDERS', 'READ_SCOPE'
)
foreach ($name in $cleared) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }

function Stop-With([string]$message) {
  Write-Host $message -ForegroundColor Red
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

if ($Stop) { Stop-Served; Write-Host 'Stopped.'; exit 0 }
Stop-Served

foreach ($port in $ApiPort, $WebPort) {
  if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    Stop-With "Port $port is in use: stop what is running there first."
  }
}

$ids = $releases | ForEach-Object { $_.Id }
if ($Show -ne '') { $From = $Show; $To = $Show }
if ($To -eq '') { $To = $ids[-1] }
$first = [array]::IndexOf($ids, $From)
$last = [array]::IndexOf($ids, $To)
if ($first -lt 0 -or $last -lt $first) { Stop-With "No steps from '$From' to '$To'. The steps: $($ids -join ', ')" }
if ($first -gt 0 -and -not (Test-Path $pglite)) { Stop-With "No data in $pglite yet: run from 'prod' first." }

New-Item -ItemType Directory -Force $Data, $logs, $builds | Out-Null
if ($Show -eq '' -and $first -eq 0 -and (Test-Path $pglite)) { Remove-Item -Recurse -Force $pglite }

if (-not (Test-Path (Join-Path $Steps '.git'))) {
  Invoke-Quiet "git -C `"$root`" worktree add --detach `"$Steps`" 73e808bf" | Out-Null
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

$env:DATABASE_URL = 'pglite://' + ($pglite -replace '\\', '/')
$env:ADMIN_TOKEN = $secrets.admin
$env:AUTH_SECRET = $secrets.auth
$env:FORWARD_SECRET = $secrets.forward
$env:AUTH_URL = $webUrl
$env:APP_URL = $apiUrl
$env:NODE_OPTIONS = '--max-old-space-size=6144'
if (-not $env:DATABASE_URL.StartsWith('pglite://')) { Stop-With 'Refusing: DATABASE_URL is not a local PGlite folder.' }

$script:apiProcess = $null
$script:webProcess = $null
$script:log = $null
$script:step = ''
$script:failures = @()

function Write-Step([string]$text) {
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
  if ($release.Build) {
    Invoke-Quiet "git -C `"$Steps`" checkout --detach -q --force $($release.Build[0])" | Out-Null
    if ($LASTEXITCODE -ne 0) { Stop-With "Could not check out $($release.Build[0])." }
    Invoke-Quiet "git -C `"$Steps`" -c user.name=rehearsal -c user.email=rehearsal@localhost cherry-pick $($release.Build[1])" | Out-Null
    if ($LASTEXITCODE -ne 0) { Stop-With "The cherry-pick of $($release.Build[1]) on $($release.Build[0]) failed." }
    $changed = Invoke-Quiet "git -C `"$Steps`" diff --name-only $($release.Build[0]) HEAD"
    Write-Step "  built $($release.Build[1]) on $($release.Build[0]); it changes:"
    Write-Lines $changed
  } else {
    Invoke-Quiet "git -C `"$Steps`" checkout --detach -q --force $($release.Commit)" | Out-Null
    if ($LASTEXITCODE -ne 0) { Stop-With "Could not check out $($release.Commit)." }
  }
  return (Invoke-Quiet "git -C `"$Steps`" rev-parse HEAD") | Select-Object -First 1
}

function Install-IfNeeded {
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

function Build-Api([string]$id) {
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

function Show-Report([string]$when, [string[]]$checks) {
  Write-Step "  $when"
  $lines = Invoke-Quiet "node `"$report`" `"$pglite`" `"$api`" $($checks -join ' ')"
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

function Start-Web {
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
  $copy = Join-Path $Data 'show'
  if (Test-Path $copy) { Remove-Item -Recurse -Force $copy }
  Copy-Item -Recurse $snapshot $copy
  $env:DATABASE_URL = 'pglite://' + ($copy -replace '\\', '/')
  $null = Start-Api 'dist' "show-$Show"
  Start-Web
  @{ api = $script:apiProcess.Id; web = $script:webProcess.Id } | ConvertTo-Json | Out-File -Encoding ascii $served
  Write-Host "Showing $Show on a copy: $webUrl (API $apiUrl). Stop with -Stop." -ForegroundColor Green
  exit 0
}

$previous = if ($first -gt 0) { $releases[$first - 1] } else { $null }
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

  if ($previous) {
    # A built release (11) is compared as built: what production would run by then.
    $base = if ($previous.Sha) { $previous.Sha } elseif ($previous.Commit) { $previous.Commit } else { Stop-With "Run from $($previous.Id): $($release.Id) is checked against its build." }
    $env:SHAPE_BASE = $base
    $said = Invoke-InApi 'pnpm db:check'
    Remove-Item Env:SHAPE_BASE
    Write-Step "  db:check against $base"
    Write-Lines ($said | Select-Object -Last 4)
    Test-That ($script:code -eq 0) "db:check with SHAPE_BASE=$base"
    $null = Show-Report 'before' $checks
  }

  if ($release.Simulated -and $previous) {
    # The C23.6 release-day steps (docs/operations.md): the export is taken before the release,
    # from the release production still runs; simulated --file reads it after the upgrade.
    $export = Join-Path $Data "export-before-$($release.Id).ndjson"
    $null = Start-Previous $previous "$($release.Id)-export"
    Write-Step "  export before the release, from $($previous.Id)"
    Test-That ((Invoke-Backend "export --out `"$export`"") -eq 0) 'export'
    Stop-Previous
  }

  # The workflow's "Rehearse on it": migrations production lacks run on a copy first.
  $status = Invoke-InApi 'node scripts/migrate.mjs status'
  if ($previous -and (($status -join ' ') -match 'pending')) {
    $copy = Join-Path $Data 'rehearsal-copy'
    if (Test-Path $copy) { Remove-Item -Recurse -Force $copy }
    Copy-Item -Recurse $pglite $copy
    $real = $env:DATABASE_URL
    $env:DATABASE_URL = 'pglite://' + ($copy -replace '\\', '/')
    $said = Invoke-InApi 'node scripts/migrate.mjs'
    $env:DATABASE_URL = $real
    Remove-Item -Recurse -Force $copy
    Write-Step '  migrations rehearsed on a copy'
    Write-Lines $said
    Test-That ($script:code -eq 0) 'the migrations pass on a copy'
  }

  $said = Invoke-InApi 'node scripts/migrate.mjs'
  Write-Step '  migrate'
  Write-Lines $said
  Test-That ($script:code -eq 0) 'migrate'

  $null = Start-Api 'dist' $release.Id -Seed:([bool]$release.Seed)
  $said = Invoke-InApi 'node scripts/migrate.mjs upgrade'
  Write-Step '  row upgrades'
  Write-Lines $said
  Test-That ($script:code -eq 0) 'the row upgrades'

  Write-Step '  health'
  Test-That ((Invoke-Backend 'health --expect current') -eq 0) 'health says current'

  if ($release.Seed) {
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
  if ($release.Simulated -and $previous) {
    Write-Step '  simulated --file, on the export from before the release'
    $null = Invoke-Backend "simulated --file `"$export`""
    Write-Step '  simulated, on the live store'
    $null = Invoke-Backend 'simulated'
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
  $upgrades = @((Get-Row $after 'upgrades').rows | ForEach-Object { $_.name })
  foreach ($name in @($release.Upgrades)) {
    if ($name) { Test-That ($upgrades -contains $name) "upgrade $name applied" }
  }
  if ($release.Shape) {
    # store_meta.shape is the highest shape written: it reaches the release's writes with the
    # first write after it (an upgrade, or anyone using the app), not at the deploy.
    $shape = (Get-Row $after 'meta').rows[0].shape
    Test-That ($shape -le $release.Shape) "store_meta.shape at most $($release.Shape), $($release.Shape) after the first write (reads $shape)"
  }
  Test-That (@((Get-Row $after 'invalid').rows).Count -eq 0) 'no invalid index'

  # Rolling back: the previous release's API on this data, as a Vercel rollback would leave it.
  if ($previous -and ($release.Upgrades -or $release.Shape)) {
    Write-Step "  rolled back to $($previous.Id): its API on this data says"
    Write-Lines (Start-Previous $previous "$($release.Id)-rollback")
    Stop-Previous
  }

  $snapshot = Join-Path $Data "after-$($release.Id)"
  if (Test-Path $snapshot) { Remove-Item -Recurse -Force $snapshot }
  Copy-Item -Recurse $pglite $snapshot
  $previous = $release
}

if ($Serve) {
  $null = Start-Api 'dist' "$($releases[$last].Id)-served"
  Start-Web
  @{ api = $script:apiProcess.Id; web = $script:webProcess.Id } | ConvertTo-Json | Out-File -Encoding ascii $served
  Write-Host "Serving $($releases[$last].Id): $webUrl (API $apiUrl). Stop with -Stop." -ForegroundColor Green
}

Write-Host ''
if ($script:failures.Count -eq 0) { Write-Host 'Every check passed.' -ForegroundColor Green }
else {
  Write-Host 'Failed:' -ForegroundColor Red
  $script:failures | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  exit 1
}
