# core/upgrade.ps1 - vidagent SELF-upgrade (no git needed on the target machine).
# Checks GitHub tags for a newer release, downloads the codeload zip, and syncs it over
# this folder - NEVER touching your config\opencode.json (token stays).
# Usage: upgrade.ps1 [-CheckOnly] [-Yes] [-Force]
param([switch]$CheckOnly, [switch]$Yes, [switch]$Force)
$ErrorActionPreference = "Continue"
try { $host.UI.RawUI.WindowTitle = "vidagent upgrade" } catch {}
$ROOT = Split-Path -Parent $PSScriptRoot
Set-Location $env:TEMP

. (Join-Path $PSScriptRoot "lib\common.ps1")
. (Join-Path $PSScriptRoot "lib\tools.ps1")
. (Join-Path $PSScriptRoot "lib\gui.ps1")

$REPO = "zamdevio/vidagent"
$hdr = @{ "User-Agent" = "vidagent-upgrade" }

$localV = "0.0.0"
if (Test-Path "$ROOT\VERSION") { $localV = (Get-Content "$ROOT\VERSION" -ErrorAction SilentlyContinue | Select-Object -First 1).Trim() }

Write-Host "=== vidagent self-upgrade ===" -ForegroundColor Cyan
Ok "installed version: $localV"

Info "checking GitHub for the latest release..."
try { $tags = Invoke-RestMethod "https://api.github.com/repos/$REPO/tags" -Headers $hdr -TimeoutSec 20 }
catch { Warn "could not reach GitHub API - check network"; exit 1 }

$versions = @($tags | ForEach-Object { $_.name } |
    Where-Object { $_ -match '^v?\d+\.\d+\.\d+$' } |
    ForEach-Object { $_ -replace '^v', '' } |
    Sort-Object { [version]$_ })
if (-not $versions.Count) { Warn "no release tags found on $REPO"; exit 1 }
$latest = $versions[-1]
Ok "latest release: $latest"

$newer = $false
try { if ([version]$latest -gt [version]$localV) { $newer = $true } } catch { $newer = $true }

if ($CheckOnly) { if ($newer) { Write-Host "UPDATE AVAILABLE: $localV -> $latest"; exit 10 } else { Write-Host "vidagent is up to date."; exit 0 } }

if (-not $newer -and -not $Force) {
    Ok "vidagent is up to date ($localV) - nothing to do. Use -Force to reinstall the same version."
    exit 0
}

if (-not $Yes) {
    if (-not (Show-ConfirmYes "Upgrade vidagent $localV -> $latest ?`n`nYour config\opencode.json (token) is preserved.`nScripts and docs are replaced." "Self-upgrade")) {
        Write-Host "Cancelled."; exit 0
    }
}

Info "downloading v$latest..."
$zip = "$env:TEMP\vidagent-$latest.zip"
try { Invoke-WebRequest "https://codeload.github.com/$REPO/zip/refs/tags/v$latest" -OutFile $zip -UseBasicParsing }
catch { Warn "download failed: $($_.Exception.Message)"; exit 1 }

$extract = "$env:TEMP\vidagent-upgrade-$latest"
if (Test-Path $extract) { Remove-Item $extract -Recurse -Force -ErrorAction SilentlyContinue }
Expand-Archive $zip $extract -Force
$src = (Get-ChildItem $extract -Directory | Select-Object -First 1).FullName

# protect the token config
$cfgBak = "$env:TEMP\vidagent-cfg-backup.json"
$hadCfg = $false
if (Test-Path "$ROOT\config\opencode.json") { Copy-Item "$ROOT\config\opencode.json" $cfgBak -Force; $hadCfg = $true }

Info "syncing v$latest into $ROOT ..."
Copy-Item "$src\*" $ROOT -Recurse -Force
if ($hadCfg) { Copy-Item $cfgBak "$ROOT\config\opencode.json" -Force; Remove-Item $cfgBak -ErrorAction SilentlyContinue }
Set-Content "$ROOT\VERSION" $latest -Encoding UTF8
Remove-Item $extract -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item $zip -Force -ErrorAction SilentlyContinue

Ok "vidagent upgraded: $localV -> $latest"
Write-Host "Config, tokens and MCP wiring were preserved. New OpenCode sessions pick up changes automatically." -ForegroundColor Green
