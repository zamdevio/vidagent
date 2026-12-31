# vidagent installer — download a release binary, verify SHA256, install to PATH.
# Windows native (PowerShell). Requires: Invoke-WebRequest + Expand-Archive + Get-FileHash.

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"  # Invoke-WebRequest progress is slow in PS 5.1

# ── defaults ──
$Repo = "zamdevio/vidagent"
$Version = if ($env:VIDAGENT_VERSION) { $env:VIDAGENT_VERSION } else { "" }
$BinDir = if ($env:VIDAGENT_BIN_DIR) { $env:VIDAGENT_BIN_DIR } else {
  Join-Path $env:LOCALAPPDATA "vidagent"
}

function Stop-Install($msg) {
  Write-Host "install.ps1: $msg" -ForegroundColor Red
  exit 1
}

# ── platform detect ──
$Arch = $env:PROCESSOR_ARCHITECTURE
switch ($Arch) {
  "AMD64" { $Target = "windows-x64" }
  "ARM64" {
    Write-Host "This machine is ARM64. The release archive is the x64 build and needs x64 emulation."
    Stop-Install "Unsupported architecture: $Arch. Install the npm package instead: npm install -g vidagent"
  }
  default { Stop-Install "Unsupported architecture: $Arch. Install the npm package instead: npm install -g vidagent" }
}

# ── deps check ──
foreach ($Name in @("Invoke-WebRequest", "Expand-Archive", "Get-FileHash")) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    Stop-Install "Missing $Name. Update PowerShell, then run this installer again."
  }
}

# ── resolve version ──
if (-not $Version) {
  Write-Host "Fetching latest release..."
  try {
    $Release = Invoke-RestMethod "https://api.github.com/repos/$Repo/releases/latest" -TimeoutSec 15
    $Version = $Release.tag_name -replace '^v', ''
  } catch {
    Stop-Install "Could not determine the latest version. Set `$Version or VIDAGENT_VERSION to pin one."
  }
}
Write-Host "Installing vidagent $Version ($Target)"

$Archive = "vidagent-windows-x64.zip"
$DownloadUrl = "https://github.com/$Repo/releases/download/v$Version/$Archive"
$TmpDir = Join-Path $env:TEMP "vidagent-install-$(Get-Random)"
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null
$ArchivePath = Join-Path $TmpDir $Archive

# ── download ──
Write-Host "Downloading $Archive..."
try {
  Invoke-WebRequest -Uri $DownloadUrl -OutFile $ArchivePath -UseBasicParsing -TimeoutSec 120
} catch {
  Stop-Install "Download failed: $DownloadUrl"
}
if ((Get-Item $ArchivePath).Length -eq 0) {
  Stop-Install "The downloaded archive is empty. The download was left uninstalled."
}

# ── verify ──
Write-Host "Verifying SHA256..."
try {
  $SumsUrl = "https://github.com/$Repo/releases/download/v$Version/SHA256SUMS"
  $SumsRaw = (Invoke-WebRequest -Uri $SumsUrl -UseBasicParsing -TimeoutSec 15).Content
  # Windows PowerShell 5.1 returns .Content as byte[] for text/plain without charset.
  if ($SumsRaw -is [byte[]]) { $Sums = [System.Text.Encoding]::UTF8.GetString($SumsRaw) }
  else { $Sums = [string]$SumsRaw }
  $Expected = ($Sums -split "`n" | Where-Object { $_ -like "*$Archive*" }) -split '\s+' | Select-Object -First 1
  if ($Expected) {
    $Actual = (Get-FileHash $ArchivePath -Algorithm SHA256).Hash.ToLower()
    if ($Actual -ne $Expected.ToLower()) {
      Stop-Install "SHA256 mismatch: expected $Expected, got $Actual"
    }
    Write-Host "SHA256 verified."
  } else {
    Write-Host "WARNING: no SHA256SUMS found for this release - skipping verification."
  }
} catch {
  Write-Host "WARNING: could not fetch SHA256SUMS - skipping verification."
}

# ── install ──
$ExtractDir = Join-Path $TmpDir "x"
Expand-Archive $ArchivePath $ExtractDir -Force
$ExeInArchive = "vidagent-windows-x64.exe"
$ExeName = "vidagent.exe"
$NewBin = Join-Path $ExtractDir $ExeInArchive
if (-not (Test-Path $NewBin)) { Stop-Install "Binary not found in archive." }

if (-not (Test-Path $BinDir)) { New-Item -ItemType Directory -Force -Path $BinDir | Out-Null }
Copy-Item $NewBin (Join-Path $BinDir $ExeName) -Force

# ── PATH management ──
$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($UserPath -notlike "*$BinDir*") {
  [Environment]::SetEnvironmentVariable("Path", "$UserPath;$BinDir", "User")
  Write-Host "Added $BinDir to user PATH (new terminals will pick it up)"
  Write-Host "For this session: `$env:Path = `"$BinDir;`$env:Path`""
}

Write-Host ""
Write-Host "vidagent $Version installed to $BinDir\$ExeName"
Write-Host ""
Write-Host "Next steps:"
Write-Host "  vidagent install      # pick your lane, install the editing stack"
Write-Host "  vidagent doctor       # verify everything"
Write-Host ""
Write-Host "Docs: https://github.com/$Repo"
