# core/uninstall.ps1 - vidagent uninstaller (manifest-driven, confirmations).
# Phase 2: runs in a visible console with -ChoicesFile (written by apps\select-uninstall.ps1).
param([string]$ChoicesFile)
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
. (Join-Path $PSScriptRoot "lib\ocproxy.ps1")

$M = Import-PowerShellDataFile (Join-Path $ROOT "config\components.psd1")
if (-not $M) { Write-Host "FATAL: could not read config\components.psd1" -ForegroundColor Red; exit 1 }

# ---- selections: from -ChoicesFile (headless phase 1) or inline chooser fallback
$chosen = $null
if ($ChoicesFile -and (Test-Path $ChoicesFile)) {
    $chosen = @{}
    $raw = Get-Content $ChoicesFile -Raw | ConvertFrom-Json
    foreach ($e in @($M.apps) + @($M.data)) {
        $prop = $raw.PSObject.Properties[$e.id]
        if ($prop) { $chosen[$e.id] = [bool]$prop.Value }
    }
} else {
    # direct console run: chooser inline (console shows a note while the GUI is up)
    $items = @()
    foreach ($e in @($M.apps) + @($M.data)) {
        $present = Test-ItemPresent $e
        $items += @{ id = $e.id; label = $e.label; default = $present; enabled = $present }
    }
    Write-Host "A picker window is opening - make your choices there." -ForegroundColor Cyan
    $chosen = Show-ComponentChooser $items "vidagent uninstall - choose what to remove" "Detected items are pre-checked. Undetected ones show as not available:"
}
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
            # the STANDARD Windows way: close the app, run its registered uninstaller
            # silently, verify, then sweep leftovers.
            $appMatch = $e.match
            $procMatch = if ($e.procMatch) { $e.procMatch } else { $appMatch }
            Info "closing app processes ($procMatch)..."
            Get-Process | Where-Object { $_.Name -like "*$procMatch*" } |
                Stop-Process -Force -ErrorAction SilentlyContinue
            Start-Sleep -Seconds 1

            $un = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter "Uninstall*.exe" -ErrorAction SilentlyContinue |
                  Where-Object FullName -like "*$appMatch*" | Select-Object -First 1 -ExpandProperty FullName
            $exePath = $un; $argList = @("/S")
            if (-not $exePath) {
                # registry fallback (covers installers that don't drop an Uninstall*.exe)
                $keys = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
                                       'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue
                $reg = $keys | ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue } |
                       Where-Object { $_.DisplayName -like "*$appMatch*" -and $_.UninstallString } | Select-Object -First 1
                if ($reg) {
                    # UninstallString may be: "C:\path\app.exe" --uninstall   -> parse properly
                    $s = $reg.UninstallString.Trim()
                    if ($s.StartsWith('"')) {
                        $idx = $s.IndexOf('"', 1)
                        $exePath = $s.Substring(1, $idx - 1)
                        $rest = $s.Substring($idx + 1).Trim()
                        $argList = @(); if ($rest) { $argList += ($rest -split '\s+') }
                        $argList += "/S"
                    } else {
                        $parts = $s -split '\s+', 2
                        $exePath = $parts[0]; $argList = @("/S")
                        if ($parts[1]) { $argList = @(($parts[1] -split '\s+') + "/S") }
                    }
                }
            }
            if ($exePath -and -not (Test-Path $exePath)) {
                Info "uninstaller binary no longer exists - going straight to cleanup"
                $exePath = $null
            }
            if ($exePath) {
                Info "running uninstaller: $exePath $($argList -join ' ')"
                try { Start-Process -FilePath $exePath -ArgumentList $argList -Wait -ErrorAction Stop } catch { Warn "uninstaller exit: $($_.Exception.Message)" }
            } elseif (-not $un) {
                Warn "no uninstaller found - falling back to direct cleanup"
            }

            # VERIFY - never just claim success
            if (Find-DesktopApp) {
                Warn "app still detected after uninstaller - direct cleanup"
                if ($e.dir) {
                    $d = Expand-Home $e.dir
                    if (Test-Path $d) { Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue }
                }
            }
            if ($e.dir) {
                $d = Expand-Home $e.dir
                if (Test-Path $d) { Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue; Ok "leftover dir swept: $d" }
            }
            # sweep leftover Start Menu shortcuts too
            Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs" `
                -Recurse -Filter "*.lnk" -ErrorAction SilentlyContinue |
                Where-Object Name -like "*$appMatch*" | Remove-Item -Force -ErrorAction SilentlyContinue
            # sweep leftover registry uninstall entries (e.g. OpenCode desktop leaves one behind)
            Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
                          'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
                          'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue |
                ForEach-Object {
                    $p = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
                    if ($p -and $p.DisplayName -like "*$appMatch*") {
                        Remove-Item $_.PSPath -Recurse -Force -ErrorAction SilentlyContinue
                        Ok "registry entry swept: $($p.DisplayName)"
                    }
                }
            if (-not (Find-DesktopApp)) { Ok "verified: app removed" }
            else { Warn "STILL present - remove via Windows Settings > Apps" }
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
            Refresh-Path
            if ($e.checkCmd -and (Test-Cmd $e.checkCmd)) {
                Warn "$($e.id) STILL detected - winget may need UI confirmation; re-run or use Settings > Apps"
            } else {
                Ok "$($e.id) removed and verified"
            }
        }
        'uv-remove' {
            try { winget uninstall --id $e.winget -e --silent 2>$null | Out-Null } catch {}
            $u = Expand-Home '~\.local\bin\uv.exe'
            if (Test-Path $u) { Remove-Item $u -Force -ErrorAction SilentlyContinue }
            Ok "uv removed"
        }
        'codexdriver' {
            npm uninstall -g "@openai/codex" 2>$null | Out-Null
            [Environment]::SetEnvironmentVariable("OCPROXY_API_KEY", $null, "User")
            Info "left $env:USERPROFILE\.codex\config.toml in place (manual cleanup if unwanted)"
            Refresh-Path
            if (Test-Cmd codex) { Warn "codex still found - check other installs" } else { Ok "codex driver + env removed" }
        }
        'claudedriver' {
            npm uninstall -g "@anthropic-ai/claude-code" 2>$null | Out-Null
            [Environment]::SetEnvironmentVariable("ANTHROPIC_BASE_URL", $null, "User")
            [Environment]::SetEnvironmentVariable("ANTHROPIC_AUTH_TOKEN", $null, "User")
            Refresh-Path
            if (Test-Cmd claude) { Warn "claude still found - check other installs" } else { Ok "claude driver + env wiring removed" }
        }
        'ocproxy' {
            try { [void](Invoke-OCPlain @("service", "stop")) } catch { Info "service not running" }
            foreach ($p in @("$env:APPDATA\ocproxy", "$env:LOCALAPPDATA\ocproxy", "$env:USERPROFILE\.config\ocproxy")) {
                if (Test-Path $p) { Remove-Item $p -Recurse -Force -ErrorAction SilentlyContinue; Ok "removed $p" }
            }
            npm uninstall -g "@zamdevio/ocproxy" 2>$null | Out-Null
            Remove-UserPathEntry "$env:LOCALAPPDATA\ocproxy"
            Refresh-Path
            if (Test-Cmd ocproxy) { Warn "ocproxy binary still found - check its install location" }
            else { Ok "ocproxy removed" }
        }
        default { Warn "unknown kind: $($e.kind)" }
    }
}

Write-Host "`n=== DONE ===" -ForegroundColor Green
Write-Host "This repo folder (Documents\vidagent) was NOT removed - delete it manually if you want."
