<#
  Switch the Dioramates OMP project configuration between profiles.

    .\.omp\profiles\switch-profile.ps1 quality-first
    .\.omp\profiles\switch-profile.ps1 balanced
    .\.omp\profiles\switch-profile.ps1 status

  A profile is .omp/profiles/<name>/config.yml plus .omp/profiles/<name>/agents/*.md.
  Switching copies them over .omp/config.yml and .omp/agents/ and checks the copy by SHA-256.
  Start a new omp session afterwards (settings and agents are re-read before every spawn,
  but the main session's model roles and context files are read at startup).
#>
param([Parameter(Mandatory = $true)][ValidateSet('balanced', 'quality-first', 'status')][string]$Profile)

$ErrorActionPreference = 'Stop'
$omp = Split-Path -Parent $PSScriptRoot          # .../Dioramates/.omp
$profiles = $PSScriptRoot

function Get-Hashes([string]$dir) {
  $h = @{}
  $h['config.yml'] = (Get-FileHash (Join-Path $dir 'config.yml') -Algorithm SHA256).Hash
  Get-ChildItem (Join-Path $dir 'agents') -Filter *.md | ForEach-Object { $h["agents/$($_.Name)"] = (Get-FileHash $_.FullName -Algorithm SHA256).Hash }
  return $h
}

function Test-Same([hashtable]$a, [hashtable]$b) {
  if ($a.Count -ne $b.Count) { return $false }
  foreach ($k in $a.Keys) { if (-not $b.ContainsKey($k) -or $a[$k] -ne $b[$k]) { return $false } }
  return $true
}

if ($Profile -eq 'status') {
  $live = Get-Hashes $omp
  foreach ($p in 'balanced', 'quality-first') {
    if (Test-Same $live (Get-Hashes (Join-Path $profiles $p))) { Write-Output "Active profile: $p"; exit 0 }
  }
  Write-Output 'Active profile: none (live .omp/config.yml or .omp/agents differ from both profiles)'
  exit 1
}

$src = Join-Path $profiles $Profile
if (-not (Test-Path (Join-Path $src 'config.yml'))) { throw "Profile not found: $src" }

# Refuse to overwrite live edits that belong to neither profile (e.g. /model saved a role).
$live = Get-Hashes $omp
$known = $false
foreach ($p in 'balanced', 'quality-first') { if (Test-Same $live (Get-Hashes (Join-Path $profiles $p))) { $known = $true } }
if (-not $known) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $keep = Join-Path $profiles "unsaved-$stamp"
  New-Item -ItemType Directory -Force (Join-Path $keep 'agents') | Out-Null
  Copy-Item (Join-Path $omp 'config.yml') $keep
  Copy-Item (Join-Path $omp 'agents\*.md') (Join-Path $keep 'agents')
  Write-Output "Live config matched no profile; saved it to $keep before switching."
}

Copy-Item (Join-Path $src 'config.yml') (Join-Path $omp 'config.yml') -Force
Get-ChildItem (Join-Path $omp 'agents') -Filter *.md | Remove-Item -Force
Copy-Item (Join-Path $src 'agents\*.md') (Join-Path $omp 'agents') -Force

# Context file loaded by contextFiles.extra (bare names only, found at the repo root).
$repo = Split-Path -Parent $omp
$protocolName = 'OMP-QUALITY-PROTOCOL.md'
$protocolSrc = Join-Path $src $protocolName
$protocolLive = Join-Path $repo $protocolName
if (Test-Path $protocolSrc) {
  Copy-Item $protocolSrc $protocolLive -Force
  if ((Get-FileHash $protocolSrc).Hash -ne (Get-FileHash $protocolLive).Hash) { throw "Copy check failed: $protocolLive" }
} elseif (Test-Path $protocolLive) {
  Remove-Item $protocolLive -Force
}

if (-not (Test-Same (Get-Hashes $omp) (Get-Hashes $src))) { throw "Copy check failed: live files differ from $src" }
Write-Output "Switched to $Profile (SHA-256 verified). Start a new omp session."
