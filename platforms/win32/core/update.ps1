# core/update.ps1 - update tool deps to latest, skipping already-current builds.
$ErrorActionPreference = "Continue"
try { $host.UI.RawUI.WindowTitle = "vidagent update" } catch {}
$ROOT = Split-Path -Parent $PSScriptRoot
Set-Location $env:TEMP

. (Join-Path $PSScriptRoot "lib\common.ps1")
. (Join-Path $PSScriptRoot "lib\tools.ps1")
. (Join-Path $PSScriptRoot "lib\ocproxy.ps1")

Write-Host "=== vidagent update - checking latest upstreams ===" -ForegroundColor Cyan

# ---- npm tools: only update what is actually outdated
Step "npm tools - checking for outdated (cuthol, agentcut, OpenCode V2)"
$targets = @()
try {
    $outdatedJson = npm outdated -g --json 2>$null | Out-String
    $outdated = if ($outdatedJson.Trim()) { $outdatedJson | ConvertFrom-Json } else { $null }
    foreach ($p in @("cuthol", "agentcut", "@opencode/cli")) {
        if ($outdated -and $outdated.PSObject.Properties[$p]) { $targets += $p }
        else { Ok "$p already latest" }
    }
} catch { Warn "could not query npm - assuming all need update"; $targets = @("cuthol", "agentcut", "@opencode/cli") }

if ($targets.Count -gt 0) {
    Info "updating: $($targets -join ', ')"
    try {
        npm install -g @($targets | ForEach-Object { "$_@latest" }) 2>&1 |
            ForEach-Object { $t = ($_ -replace "`r", " ").Trim(); if ($t -and $t -match 'added|changed|updated|removed') { Write-Host "      $t" -ForegroundColor DarkGray } }
        Refresh-Path
        Ok "updated: $($targets -join ', ')"
    } catch { Warn "npm update failed - check network / registry" }
} else {
    Ok "npm tools all up to date - nothing to do"
}

# ---- kinocut: uv cache refresh (next use pulls latest)
Step "kinocut (uv cache refresh - next use pulls latest)"
try { uv cache clean kinocut 2>$null | Out-Null; Ok "uv cache cleared" } catch { Warn "uv cache clean failed (harmless)" }

# ---- ocproxy: built-in upgrade
if (Test-Cmd ocproxy) {
    Step "ocproxy (built-in upgrade)"
    try {
        $chk = Invoke-OCPlain @("upgrade")
        $chk.Trim() -split "`r?`n" | Where-Object { $_ } | ForEach-Object { Write-Host "      $_" -ForegroundColor DarkGray }
        if ($chk -match 'up to date') {
            if ($chk -match '\((\d+\.\d+\.\d+)\)') { Ok "ocproxy already latest ($($Matches[1])) - skipping apply" }
            else { Ok "ocproxy already latest - skipping apply" }
        } else {
            $app = Invoke-OCPlain @("upgrade", "--apply")
            $app.Trim() -split "`r?`n" | Where-Object { $_ } | ForEach-Object { Write-Host "      $_" -ForegroundColor DarkGray }
            Ok "ocproxy upgrade applied (see log above)"
        }
    } catch { Warn "ocproxy upgrade failed - run 'ocproxy upgrade --apply' manually" }
} else { Step "ocproxy"; Set-Status "ocproxy" "skip" "not installed" }

# ---- cuthol MCP registration refresh
Step "cuthol MCP registration refresh"
try { cuthol setup --agent opencode --apply 2>&1 | Out-Null; Ok "MCP registration refreshed" } catch { Warn "cuthol setup failed (non-fatal)" }

# ---- versions now
Step "versions now"
$oc = Get-OCVersion
Ok "opencode: $oc"
foreach ($t in @("cuthol", "agentcut")) {
    $v = try { (& $t --version 2>$null | Out-String).Trim() } catch { "?" }
    Ok "${t}: $v"
}
if (Test-Cmd ocproxy) {
    Ok "ocproxy: $(Get-OCProxyVersion)"
}
Write-Host "`nDone. New OpenCode session picks up updated MCP servers." -ForegroundColor Green

# ---- vidagent self-upgrade check
Step "vidagent self"
try {
    & (Join-Path $PSScriptRoot "upgrade.ps1") -CheckOnly | Out-Host
    if ($LASTEXITCODE -eq 10) {
        if (Show-ConfirmYes "A newer vidagent release is available. Upgrade now?" "vidagent self-upgrade") {
            & (Join-Path $PSScriptRoot "upgrade.ps1") -Yes | Out-Host
        } else {
            Write-Host "      run launcher button 12 later, or: core\upgrade.ps1" -ForegroundColor DarkGray
        }
    }
} catch { Info "self-upgrade check failed (non-fatal)" }
