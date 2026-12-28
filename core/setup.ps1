# core/setup.ps1 - vidagent installer/repairer (manifest-driven).
# Phase 2: runs in a visible console with -ChoicesFile (written by apps\select-setup.ps1).
# Re-running = repair. Use -All to install everything without the chooser.
param([switch]$All, [string]$ChoicesFile)
$ErrorActionPreference = "Continue"
try { $host.UI.RawUI.WindowTitle = "vidagent setup" } catch {}
$ROOT = Split-Path -Parent $PSScriptRoot   # core/ -> repo root (BEFORE lib load)

# keep tool junk (env-var quirks etc.) out of the repo: work from a scratch dir
Set-Location $env:TEMP

# ---- shared library
. (Join-Path $PSScriptRoot "lib\common.ps1")
. (Join-Path $PSScriptRoot "lib\tools.ps1")
. (Join-Path $PSScriptRoot "lib\config.ps1")
. (Join-Path $PSScriptRoot "lib\gui.ps1")
. (Join-Path $PSScriptRoot "lib\terminal.ps1")

# ---- manifest (single source of truth)
$M = Import-PowerShellDataFile (Join-Path $ROOT "config\components.psd1")
if (-not $M) { Write-Host "FATAL: could not read config\components.psd1" -ForegroundColor Red; exit 1 }

# ---- component choices: from -ChoicesFile (headless phase 1), -All, or inline chooser fallback
$C = @{}
if ($ChoicesFile -and (Test-Path $ChoicesFile)) {
    $raw = Get-Content $ChoicesFile -Raw | ConvertFrom-Json
    foreach ($o in $M.optional) {
        $prop = $raw.PSObject.Properties[$o.id]
        if ($prop) { $C[$o.id] = [bool]$prop.Value }
    }
} elseif ($All) {
    foreach ($o in $M.optional) { $C[$o.id] = $true }
} else {
    Write-Host "A chooser window is opening - make your choices there." -ForegroundColor Cyan
    $items = foreach ($o in $M.optional) {
        @{ id = $o.id; label = $o.label; default = [bool]$o.default }
    }
    $coreLabels = ($M.core | ForEach-Object label) -join ', '
    $chosen = Show-ComponentChooser $items "vidagent setup - choose components" `
        "Required core (always installed): $coreLabels"
    if ($null -eq $chosen) { Write-Host "Cancelled."; exit 0 }
    foreach ($o in $M.optional) { $C[$o.id] = [bool]$chosen[$o.id] }
}

# ---- 0. PATH self-heal
Step "0. PATH self-heal"
Refresh-Path
Ensure-UserPathEntry "$env:APPDATA\npm"
Ensure-UserPathEntry "$env:USERPROFILE\.local\bin"
Ok "PATH refreshed"

# ---- core deps from manifest
foreach ($comp in $M.core) {
    if ($comp.kind -eq 'tool') {
        Step $comp.label
        $specs = @($comp.installers | ForEach-Object { [pscustomobject]@{ type = $_.type; id = $_.id } })
        $null = Ensure-Tool $comp.id $comp.verifyArgs $specs
    }
    elseif ($comp.kind -eq 'opencode') {
        Step $comp.label
        $null = Ensure-OpenCodeV2
    }
    elseif ($comp.kind -eq 'npm') {
        Step $comp.label
        $null = Ensure-NpmTool $comp.id $comp.pkg $comp.setupArgs
    }
}

# ---- optional components from manifest
foreach ($o in $M.optional) {
    if (-not $C[$o.id]) { Step $o.label; Set-Status $o.id "skip" "not selected"; continue }

    switch ($o.kind) {
        'speech' {
            Step $o.label
            Info "setting up parakeet engine (one-time download - progress below, be patient)..."
            try {
                cuthol setup --local-speech --engine parakeet --apply 2>&1 |
                    ForEach-Object { Write-Host "      $_" -ForegroundColor DarkGray }
                if ($LASTEXITCODE -eq 0) { Ok "local speech (parakeet) ready" }
                else { Warn "local speech exited with code $LASTEXITCODE - re-run to retry" }
            } catch { Warn "local speech failed (optional) - re-run to retry" }
        }
        'npm' {
            Step $o.label
            $null = Ensure-NpmTool $o.id $o.pkg $null
        }
        'uvx' {
            Step $o.label
            try { & $o.verify.exe @($o.verify.args) 2>$null | Out-Null; Set-Status $o.id "ok" "resolves via uvx" }
            catch { Set-Status $o.id "warn" "will auto-fetch on first use via uvx" }
        }
        'docker' {
            Step $o.label
            if (Test-Cmd docker) {
                try {
                    $running = docker ps --filter "name=$($o.container)" --format "{{.Names}}" 2>$null
                    if ($running -notcontains $o.container) {
                        $exists = docker ps -a --filter "name=$($o.container)" --format "{{.Names}}" 2>$null
                        if ($exists -contains $o.container) { docker start $o.container 2>&1 | Out-Null }
                        else { docker run -d --name $o.container -p $o.port -v "$($o.volume):/data" $o.image 2>&1 | Out-Null }
                    }
                    Set-Status $o.id "ok" "container on http://localhost:$($o.port.Split(':')[0])"
                } catch { Set-Status $o.id "warn" "docker failed - check Docker Desktop is running" }
            } else {
                # Docker missing -> automated install chain (one reboot + one first-launch by user, unavoidable)
                Info "Docker missing - attempting automated Docker Desktop install..."
                $wslOut = (wsl --status 2>&1 | Out-String)
                if ($wslOut -notmatch 'WSL|Linux') {
                    Info "enabling WSL2 (needs admin + possible REBOOT)..."
                    try { wsl --install --no-distribution 2>&1 | Out-Host } catch { Warn "wsl --install failed - run setup as Administrator" }
                }
                try {
                    winget install --id $o.dockerWinget -e --silent --accept-package-agreements --accept-source-agreements
                    Set-Status $o.id "fixed" "Docker Desktop installed - REBOOT if asked, start Docker once (accept license), then RE-RUN setup to finish YABBE"
                } catch {
                    Set-Status $o.id "warn" "auto-install failed - install Docker Desktop manually (docker.com), then re-run setup"
                }
            }
        }
        'desktop' {
            Step $o.label
            $desk = Find-DesktopApp
            if ($desk) { Set-Status $o.id "ok" $desk }
            else {
                try {
                    $installer = "$env:TEMP\opencode-desktop-setup.exe"
                    Invoke-WebRequest $o.url -OutFile $installer -UseBasicParsing
                    Start-Process $installer   # NON-BLOCKING: script continues while user clicks through
                    Set-Status $o.id "fixed" "installer launched - click through it, then launcher button 5"
                } catch { Set-Status $o.id "warn" "download failed (optional) - TUI/Web UI still work" }
            }
        }
    }
}

# ---- OpenCode config from manifest (V2 shape, self-healing)
Step "OpenCode config (V2)"
$cfg = Read-OCConfig

# build MCP specs only for components that were kept (core cuthol + selected optionals)
$mcpSpecs = @()
foreach ($comp in @($M.core) + @($M.optional | Where-Object { $C[$_.id] })) {
    if ($comp.mcp) {
        $cmd = foreach ($part in $comp.mcp.command) {
            if ($part -eq '<cutholBin>') { Get-CutholMcpCommand } else { $part }
        }
        # Get-CutholMcpCommand returns an array; flatten nested arrays
        $flat = @(); foreach ($c in $cmd) { if ($c -is [array]) { $flat += $c } else { $flat += $c } }
        $spec = @{ id = $comp.id; command = $flat }
        if ($comp.mcp.env) { $spec.env = $comp.mcp.env }
        $mcpSpecs += $spec
    }
}
$cfg = Update-OCMcp $cfg $mcpSpecs

# ocproxy provider: non-blocking; keeps existing when you press Enter
$ocproxyUrl = Read-Host "ocproxy base URL (Enter to keep existing/skip)"
if ($ocproxyUrl) {
    $k = Read-Host "freeai.com token (Enter to keep existing)"
    $cfg = Set-OCProvider $cfg $ocproxyUrl $k
    if (Test-OCProxy $ocproxyUrl $k) { Ok "ocproxy reachable" } else { Warn "ocproxy not reachable now - edit config later" }
}

$null = Save-OCConfig $cfg
Copy-OCConfigToRepo $ROOT
try { & opencode mcp list 2>&1 | Out-Host } catch {}

# ---- done
$good = Show-Summary
if ($good) {
    Write-Host "Open OpenCode via launcher: TUI (3) / Web (4) / Desktop (5)." -ForegroundColor Green
}
