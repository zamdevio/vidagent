# core/doctor.ps1 - health check: tool versions, MCP config sanity, optional deep checks.
$ErrorActionPreference = "Continue"
try { $host.UI.RawUI.WindowTitle = "vidagent doctor" } catch {}
$ROOT = Split-Path -Parent $PSScriptRoot   # core/ -> repo root (BEFORE lib load)

# keep tool junk (env-var quirks etc.) out of the repo: work from a scratch dir
Set-Location $env:TEMP

. (Join-Path $PSScriptRoot "lib\common.ps1")
. (Join-Path $PSScriptRoot "lib\tools.ps1")
. (Join-Path $PSScriptRoot "lib\config.ps1")

$M = Import-PowerShellDataFile (Join-Path $ROOT "config\components.psd1")
Write-Host "=== vidagent doctor ===" -ForegroundColor Cyan

# ---- tools (checked by manifest kind, not blindly by id)
$results = @()
foreach ($comp in @($M.core) + @($M.optional)) {
    $label = $comp.label
    switch ($comp.kind) {
        'tool' {
            $c = Test-Cmd $comp.id
            if ($c) {
                $ver = try { (& $c.Name $comp.verifyArgs 2>$null | Select-Object -First 1) } catch { "" }
                $results += [pscustomobject]@{ Check = $label; Result = "ok"; Detail = ([string]$ver).Trim() }
            } else { $results += [pscustomobject]@{ Check = $label; Result = "MISSING"; Detail = "run setup" } }
        }
        'opencode' {
            $v = Get-OCVersion
            if ($v) { $results += [pscustomobject]@{ Check = $label; Result = "ok"; Detail = $v } }
            else { $results += [pscustomobject]@{ Check = $label; Result = "MISSING"; Detail = "run setup" } }
        }
        'npm' {
            $ok = $false
            try { & $comp.id --version 2>$null | Out-Null; $ok = ($LASTEXITCODE -eq 0) } catch {}
            if ($ok) { $results += [pscustomobject]@{ Check = $label; Result = "ok"; Detail = "" } }
            else { $results += [pscustomobject]@{ Check = $label; Result = "MISSING"; Detail = "run setup" } }
        }
        'uvx' {
            try { & $comp.verify.exe @($comp.verify.args) 2>$null | Out-Null
                  $results += [pscustomobject]@{ Check = $label; Result = "ok"; Detail = "uvx" } }
            catch { $results += [pscustomobject]@{ Check = $label; Result = "MISSING"; Detail = "run setup" } }
        }
        'docker' {
            if (Test-Cmd docker) {
                $run = docker ps --filter "name=$($comp.container)" --format "{{.Names}}" 2>$null
                if ($run -contains $comp.container) { $results += [pscustomobject]@{ Check = $label; Result = "ok"; Detail = "container running" } }
                else { $results += [pscustomobject]@{ Check = $label; Result = "NOT RUNNING"; Detail = "setup or docker start" } }
            } else { $results += [pscustomobject]@{ Check = $label; Result = "SKIP"; Detail = "Docker not installed (optional)" } }
        }
        'speech' { $results += [pscustomobject]@{ Check = $label; Result = "see below"; Detail = "cuthol doctor" } }
        'desktop' {
            $desk = Find-DesktopApp
            if ($desk) { $results += [pscustomobject]@{ Check = $label; Result = "ok"; Detail = $desk } }
            else { $results += [pscustomobject]@{ Check = $label; Result = "SKIP"; Detail = "not installed (optional)" } }
        }
    }
}
$results | Format-Table -AutoSize

# ---- config sanity
Write-Host "`n=== config ===" -ForegroundColor Cyan
$cfg = Read-OCConfig
if ($cfg.mcp -and $cfg.mcp.servers) {
    foreach ($s in $cfg.mcp.servers.PSObject.Properties.Name) { Ok "mcp server configured: $s" }
} else { Warn "no MCP servers in config - run setup" }
if ($cfg.provider -and $cfg.provider.openai -and $cfg.provider.openai.baseURL) {
    Ok "provider: $($cfg.provider.openai.baseURL)"
    if (-not $cfg.provider.openai.apiKey) { Warn "provider apiKey is empty" }
} else { Warn "no provider configured - ocproxy/freeai creds missing" }

# ---- deep checks (optional tools if present)
Write-Host "`n=== deep checks ===" -ForegroundColor Cyan
try { cuthol doctor 2>&1 | Out-Host } catch { Warn "cuthol doctor failed" }
if (Get-ToolExe "uvx") {
    try { uvx --from kinocut==2.4.0 kino doctor 2>&1 | Out-Host } catch { Warn "kinocut doctor failed" }
}
if (Test-Cmd opencode) { try { opencode mcp list 2>&1 | Out-Host } catch {} }

Write-Host "`nDone. Anything MISSING above -> launcher button 1 (setup)." -ForegroundColor Green
