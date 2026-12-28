# core/update.ps1 - update all tool deps to latest (survives upstream releases).
$ErrorActionPreference = "Continue"
try { $host.UI.RawUI.WindowTitle = "vidagent update" } catch {}
$ROOT = Split-Path -Parent $PSScriptRoot
Set-Location $env:TEMP

. (Join-Path $PSScriptRoot "lib\common.ps1")
. (Join-Path $PSScriptRoot "lib\tools.ps1")

Write-Host "=== vidagent update - pulling latest upstream tools ===" -ForegroundColor Cyan

Step "npm tools (cuthol, agentcut, OpenCode V2)"
try {
    npm install -g cuthol@latest agentcut@latest "@opencode/cli@latest" 2>&1 | Out-Null
    Refresh-Path
    Ok "npm tools updated to latest"
} catch { Warn "npm update failed - check network / registry" }

Step "kinocut (uv cache refresh - next use pulls latest)"
try { uv cache clean kinocut 2>$null | Out-Null; Ok "uv cache cleared" } catch { Warn "uv cache clean failed (harmless)" }

Step "cuthol MCP registration refresh"
try { cuthol setup --agent opencode --apply 2>&1 | Out-Null; Ok "MCP registration refreshed" } catch { Warn "cuthol setup failed (non-fatal)" }

Step "versions now"
$oc = Get-OCVersion
Ok "opencode: $oc"
foreach ($t in @("cuthol", "agentcut")) {
    $v = try { (& $t --version 2>$null | Out-String).Trim() } catch { "?" }
    Ok "${t}: $v"
}

Write-Host "`nDone. New OpenCode session picks up updated MCP servers." -ForegroundColor Green
