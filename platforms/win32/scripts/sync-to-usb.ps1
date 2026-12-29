# scripts/sync-to-usb.ps1 - copy the repo to a USB stick for a friend's PC.
# Usage: .\sync-to-usb.ps1 E:            (no secrets copied)
#        .\sync-to-usb.ps1 E: -WithSecrets   (also copies config\opencode.json - has your token!)
param(
    [Parameter(Mandatory = $true)][string]$DriveLetter,
    [switch]$WithSecrets
)
$ErrorActionPreference = "Stop"
$ROOT = Split-Path -Parent $PSScriptRoot   # scripts/ -> repo root
$dest = "$($DriveLetter.TrimEnd(':')):\vidagent"

if (-not (Test-Path "$($DriveLetter):\\")) { Write-Host "Drive $DriveLetter`: not found." -ForegroundColor Red; exit 1 }

Write-Host "Copying repo to $dest (excluding heavy junk)..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $dest | Out-Null

# exclude nothing special - repo is small; skip secrets unless asked
Copy-Item "$ROOT\*" $dest -Recurse -Force
if (-not $WithSecrets) {
    Remove-Item "$dest\config\opencode.json" -Force -ErrorAction SilentlyContinue
    Write-Host "Secrets NOT copied (config\opencode.json skipped). Your friend runs setup.bat and enters their own token." -ForegroundColor Green
} else {
    Write-Host "WARNING: token-carrying config copied. Keep the stick safe!" -ForegroundColor Yellow
}
Write-Host "Done -> $dest" -ForegroundColor Green
