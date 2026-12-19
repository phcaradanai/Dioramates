param(
  [Parameter(Mandatory=$true)][string]$Exe,
  [string]$Profile = '',
  [int]$Seconds = 14,
  [string]$Label = 'probe',
  [string]$OutDir = 'reports/tmp/startup-c19/raw',
  [string[]]$ExtraArgs = @(),
  [switch]$Screenshot,
  [switch]$ElectronLogging
)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$out = Join-Path $root $OutDir
New-Item -ItemType Directory -Force -Path $out | Out-Null
# A normal Explorer double-click never inherits the harness's ELECTRON_RUN_AS_NODE=1 (which turns Electron into Node and exits silently).
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue
if ($Profile) { $env:PB_USER_DATA = [System.IO.Path]::GetFullPath((Join-Path $root $Profile)) } else { Remove-Item Env:PB_USER_DATA -ErrorAction SilentlyContinue }
if ($ElectronLogging) { $env:ELECTRON_ENABLE_LOGGING = '1' }
$stdout = Join-Path $out "$Label.stdout.log"; $stderr = Join-Path $out "$Label.stderr.log"
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$spArgs = @{ FilePath = ([System.IO.Path]::GetFullPath((Join-Path $root $Exe))); PassThru = $true; RedirectStandardOutput = $stdout; RedirectStandardError = $stderr }
if ($ExtraArgs -and $ExtraArgs.Count -gt 0) { $spArgs.ArgumentList = $ExtraArgs }
$p = Start-Process @spArgs
$samples = @()
for ($i = 0; $i -lt $Seconds; $i++) {
  Start-Sleep -Milliseconds 1000
  $p.Refresh()
  $procs = @(Get-Process -Name 'Dioramates','electron' -ErrorAction SilentlyContinue | ForEach-Object { $_.Refresh(); [pscustomobject]@{ id=$_.Id; name=$_.ProcessName; handle=$_.MainWindowHandle.ToInt64(); title=$_.MainWindowTitle; responding=$_.Responding; wsMB=[math]::Round($_.WorkingSet64/1MB,1); cpu=[math]::Round($_.CPU,2) } })
  $samples += [pscustomobject]@{ t=$i+1; exited=$p.HasExited; exitCode=$(if ($p.HasExited) { $p.ExitCode } else { $null }); procs=$procs }
  if ($p.HasExited -and $i -ge 1) { break }
}
$report = [pscustomobject]@{ label=$Label; exe=$Exe; profile=$(if ($Profile) { $Profile } else { '(real user profile)' }); startedAt=(Get-Date).ToString('o'); elapsedMs=$sw.ElapsedMilliseconds; mainPid=$p.Id; exited=$p.HasExited; exitCode=$(if ($p.HasExited) { $p.ExitCode } else { $null }); samples=$samples; stdout=$stdout; stderr=$stderr }
$report | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 (Join-Path $out "$Label.probe.json")
$last = $samples[-1]
Write-Output "PROBE $Label exited=$($last.exited) exit=$($last.exitCode) elapsedMs=$($sw.ElapsedMilliseconds) procs=$($last.procs.Count)"
foreach ($pr in $last.procs) { Write-Output "  pid=$($pr.id) $($pr.name) hwnd=$($pr.handle) title='$($pr.title)' responding=$($pr.responding) wsMB=$($pr.wsMB) cpu=$($pr.cpu)" }
if ($Screenshot) {
  try {
    Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing
    $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
    $shot = Join-Path $out "$Label.desktop.png"; $bmp.Save($shot, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
    Write-Output "SHOT $shot"
  } catch { Write-Output "SHOT-FAIL $($_.Exception.Message)" }
}
if (-not $p.HasExited) {
  try { Write-Output "LEFT-RUNNING pid=$($p.Id)" } catch {}
}
