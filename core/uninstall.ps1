# core/uninstall.ps1 - vidagent uninstaller (manifest-driven, checkbox GUI, confirmations).
$ErrorActionPreference = "Continue"
try { $host.UI.RawUI.WindowTitle = "vidagent uninstall" } catch {}
$ROOT = Split-Path -Parent $PSScriptRoot   # core/ -> repo root (BEFORE lib load)

# keep tool junk (env-var quirks etc.) out of the repo: work from a scratch dir
Set-Location $env:TEMP

. (Join-Path $PSScriptRoot "lib\common.ps1")
. (Join-Path $PSScriptRoot "lib\tools.ps1")
. (Join-Path $PSScriptRoot "lib\config.ps1")
. (Join-Path $PSScriptRoot "lib\gui.ps1")
. (Join-Path $PSScriptRoot "lib\terminal.ps1")

$M = Import-PowerShellDataFile (Join-Path $ROOT "config\components.psd1")
if (-not $M) { Write-Host "FATAL: could not read config\components.psd1" -ForegroundColor Red; exit 1 }

# ---- presence detection: only offer what's actually on this PC
function Test-ItemPresent($e) {
    if ($e.paths) {
        $any = @($e.paths | ForEach-Object { Test-Path (Expand-Home $_) }) -contains $true
        if ($any) { return $true }
    }
    if ($e.checkCmd -and (Test-Cmd $e.checkCmd)) { return $true }
    switch ($e.kind) {
        'occli' {
            return (Test-Cmd opencode) -or (Test-Path "$env:LOCALAPPDATA\opencode-cli")
        }
        'nsis' {
            return ($null -ne (Find-DesktopApp))
        }
        'docker-remove' {
            if (-not (Test-Cmd docker)) { return $false }
            return ((docker ps -a --filter "name=$($e.container)" --format "{{.Names}}" 2>$null) -contains $e.container)
        }
        'npm-uninstall' { return [bool](Test-Cmd $e.pkg) }
        'uv-cache'      { return [bool](Test-Cmd uv) }
        'uv-remove'     { return [bool](Test-Cmd uv) -or (Test-Path (Expand-Home '~\.local\bin\uv.exe')) }
        default         { return ($e.checkCmd -or $e.paths) }
    }
}

# ---- selection GUI (detected items pre-checked; undetected shown disabled)
$items = @()
foreach ($e in @($M.apps) + @($M.data)) {
    $present = Test-ItemPresent $e
    $items += @{ id = $e.id; label = $e.label; default = $present; enabled = $present }
}

$hid = Hide-MyConsole   # real conhost: hide behind the chooser
if (-not $hid) { Write-Host "A picker window is opening - make your choices there. This tab shows the removal log after you continue." -ForegroundColor Cyan }
$chosen = Show-ComponentChooser $items "vidagent uninstall - choose what to remove" "Detected items are pre-checked. Undetected ones show as not available:"
Show-MyConsole   # bring the log console back for the removal run
if ($null -eq $chosen) { Write-Host "Cancelled."; exit 0 }

$sel = @{}
foreach ($e in @($M.apps) + @($M.data)) { if ($chosen[$e.id]) { $sel[$e.id] = $e } }
if (-not $sel.Keys.Count) { Write-Host "Nothing selected."; exit 0 }

# ---- confirmations
$names = @($sel.Values | ForEach-Object label)
if (-not (Show-ConfirmRemove $names)) { Write-Host "Cancelled."; exit 0 }
foreach ($id in @($sel.Keys)) {          # snapshot - do not modify while enumerating
    if ($sel[$id].confirm) {
        if (-not (Show-ConfirmYes "Removing '$($sel[$id].label)' can break OTHER apps.`n`nReally remove it?" "Double-check")) {
            $sel.Remove($id)
        }
    }
}
if (-not $sel.Keys.Count) { Write-Host "Nothing left to remove."; exit 0 }

Write-Host "`n=== Removing ===" -ForegroundColor Cyan
foreach ($e in $sel.Values) {
    if (-not (Test-ItemPresent $e)) {
        Write-Host ("  [skip] {0} - not present anymore" -f $e.id) -ForegroundColor DarkGray
        continue
    }
    Info "$($e.id)..."
    switch ($e.kind) {
        'occli' {
            npm uninstall -g "@opencode/cli" 2>$null | Out-Null
            npm uninstall -g "opencode-ai" 2>$null | Out-Null
            if (Test-Path "$env:LOCALAPPDATA\opencode-cli") { Remove-Item "$env:LOCALAPPDATA\opencode-cli" -Recurse -Force -ErrorAction SilentlyContinue }
            Remove-UserPathEntry "$env:LOCALAPPDATA\opencode-cli"
            Ok "OpenCode CLI removed"
        }
        'nsis' {
            $un = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter "Uninstall*.exe" -ErrorAction SilentlyContinue |
                  Where-Object FullName -like "*$($e.match)*" | Select-Object -First 1 -ExpandProperty FullName
            if (-not $un) {
                # registry fallback (covers installers that don't drop an Uninstall*.exe)
                $keys = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
                                       'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue
                $reg = $keys | ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue } |
                       Where-Object { $_.DisplayName -like "*$($e.match)*" -and $_.UninstallString } | Select-Object -First 1
                if ($reg) { $un = $reg.UninstallString }
            }
            if ($un) { Info "running: $un"; Start-Process cmd.exe -ArgumentList "/c", "`"$un`" /S" -Wait; Ok "removed via uninstaller" }
            else { Warn "uninstaller not found - remove via Windows Settings > Apps" }
        }
        'npm-uninstall' {
            npm uninstall -g $e.pkg 2>$null | Out-Null
            Ok "$($e.pkg) removed"
        }
        'uv-cache' {
            try { uv cache clean $e.pkg 2>$null | Out-Null; Ok "$($e.pkg) uv cache cleaned" }
            catch { Warn "could not clean uv cache - harmless leftovers" }
        }
        'paths' {
            foreach ($p in $e.paths) {
                $ep = Expand-Home $p
                if (Test-Path $ep) { Remove-Item $ep -Recurse -Force -ErrorAction SilentlyContinue; Ok "removed $ep" }
            }
        }
        'docker-remove' {
            try {
                docker rm -f $e.container 2>$null | Out-Null
                docker volume rm $e.volume 2>$null | Out-Null
                Ok "container + volume removed"
            } catch { Warn "docker removal failed - is Docker running?" }
        }
        'winget-uninstall' {
            try { winget uninstall --id $e.winget -e --silent 2>$null | Out-Null } catch {}
            if ($e.paths) {
                foreach ($p in $e.paths) {
                    $ep = Expand-Home $p
                    if (Test-Path $ep) { Remove-Item $ep -Recurse -Force -ErrorAction SilentlyContinue }
                }
            }
            Ok "$($e.id) removed (winget may prompt - check its window)"
        }
        'uv-remove' {
            try { winget uninstall --id $e.winget -e --silent 2>$null | Out-Null } catch {}
            $u = Expand-Home '~\.local\bin\uv.exe'
            if (Test-Path $u) { Remove-Item $u -Force -ErrorAction SilentlyContinue }
            Ok "uv removed"
        }
        default { Warn "unknown kind: $($e.kind)" }
    }
}

Write-Host "`n=== DONE ===" -ForegroundColor Green
Write-Host "This repo folder (Documents\vidagent) was NOT removed - delete it manually if you want."
