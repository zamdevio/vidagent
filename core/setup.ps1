# core/setup.ps1 - vidagent installer/repairer (manifest-driven).
# Phase 2: runs in a visible console with -ChoicesFile (written by apps\select-setup.ps1).
# Re-running = repair. Use -All to install everything without the chooser.
# Use -Force (or the chooser's force checkbox) to REINSTALL even healthy components.
param([switch]$All, [string]$ChoicesFile, [switch]$Force)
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
. (Join-Path $PSScriptRoot "lib\ocproxy.ps1")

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
    $forceProp = $raw.PSObject.Properties['__force']
    if ($forceProp -and $forceProp.Value) { $Force = $true }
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

if ($Force) {
    Write-Host "" 
    Write-Host "FORCE REINSTALL mode: healthy components will be reinstalled anyway." -ForegroundColor Yellow
    if (-not (Show-ConfirmYes "Force reinstall will re-download and reinstall everything you selected.`n`nExisting installs are replaced in place. Continue?" "Force reinstall")) {
        Write-Host "Cancelled."; exit 0
    }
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
        $null = Ensure-Tool $comp.id $comp.verifyArgs $specs $Force
    }
    elseif ($comp.kind -eq 'opencode') {
        Step $comp.label
        if ($Force) { Info "FORCE requested - running the full V2 repair chain..." }
        $null = Ensure-OpenCodeV2
    }
    elseif ($comp.kind -eq 'npm') {
        Step $comp.label
        $null = Ensure-NpmTool $comp.id $comp.pkg $comp.setupArgs $Force
    }
}

# ---- optional components from manifest
foreach ($o in $M.optional) {
    if (-not $C[$o.id]) { Step $o.label; Set-Status $o.id "skip" "not selected"; continue }

    switch ($o.kind) {
        'speech' {
            Step $o.label
            Info "setting up parakeet engine (one-time download - progress below, be patient)..."
            $tmp = Join-Path $env:TEMP "vidagent-speech-out.txt"
            try {
                cuthol setup --local-speech --engine parakeet --apply 2>&1 |
                    Tee-Object -FilePath $tmp |
                    ForEach-Object {
                        $t = ($_ -replace "`r", " ").Trim()
                        if ($t -and $t.Length -le 160 -and $t -notmatch '^[\|/\\\- ]+$') {
                            Write-Host "      $t" -ForegroundColor DarkGray
                        }
                    }
                if ($LASTEXITCODE -eq 0) { Ok "local speech (parakeet) ready" }
                else {
                    # parse cuthol's JSON envelope for a human-readable reason
                    $reason = $null; $fix = $null
                    try {
                        $txt = Get-Content $tmp -Raw
                        $j = [regex]::Matches($txt, '\{[\s\S]*?\}') | ForEach-Object Value |
                             ForEach-Object { try { ($_ | ConvertFrom-Json) } catch { $null } } |
                             Where-Object { $_ -and $_.ok -eq $false } | Select-Object -First 1
                        if ($j -and $j.diagnostic) { $reason = $j.diagnostic.what; $fix = $j.diagnostic.suggestion }
                    } catch {}
                    if ($reason) {
                        Warn "local speech failed: $reason"
                        if ($fix) { Write-Host "      fix: $fix" -ForegroundColor Yellow }
                    } else { Warn "local speech exited with code $LASTEXITCODE - re-run to retry" }
                }
            } catch { Warn "local speech failed (optional) - re-run to retry" }
        }
        'npm' {
            Step $o.label
            $null = Ensure-NpmTool $o.id $o.pkg $null $Force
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
            if ($desk -and -not $Force) {
                Set-Status $o.id "ok" $desk
            } else {
                try {
                    Info "downloading + installing Desktop app SILENTLY (no installer window)..."
                    $installer = "$env:TEMP\opencode-desktop-setup.exe"
                    Invoke-VidDownload $o.url $installer "OpenCode Desktop installer"
                    Start-Process $installer -ArgumentList "/S" -Wait   # Tauri/NSIS silent, per-user, no admin
                    $desk = Find-DesktopApp
                    if ($desk) { Set-Status $o.id "fixed" $desk }
                    else { Set-Status $o.id "warn" "silent install ran but app not detected - check launcher button 5" }
                } catch { Set-Status $o.id "warn" "download/install failed (optional) - TUI/Web UI still work" }
            }
        }
        'claudedriver' {
            Step $o.label
            # 1. Claude Code CLI (free install - no subscription; we never use Anthropic billing)
            if (Test-Cmd claude) { Ok "claude CLI already present" }
            else {
                Info "installing Claude Code CLI (free install)..."
                try { npm install -g "@anthropic-ai/claude-code" 2>&1 | Out-Null; Refresh-Path } catch {}
                if (Test-Cmd claude) { Ok "claude CLI installed" }
                else { Set-Status $o.id "fail" "claude CLI install failed - re-run to retry"; continue }
            }
            # 2. wire it to ocproxy (Anthropic protocol -> free-lane upstream)
            if (Test-Cmd ocproxy) {
                $port = Get-OCProxyPort
                $upList = Invoke-OCPlain @("upstream", "list")
                if ($upList -match '(^|\s)go(\s|$)') { Ok "free-lane upstream 'go' present" }
                else {
                    Warn "no 'go' (free-lane) upstream yet - after setup run:"
                    Write-Host "      ocproxy upstream add go --type opencode-go --api-key <oc_sk_... from OpenCode free-lane auth>" -ForegroundColor Yellow
                }
                $secret = [guid]::NewGuid().ToString("N")
                $tkArgs = @("token", "add", "claude-studio", $secret)
                if (Test-OCFlag "token" "upstream") { $tkArgs += @("--upstream", "go") }
                if (Test-OCFlag "token" "protocol") { $tkArgs += @("--protocol", "anthropic") }
                $tk = Invoke-OCPlain $tkArgs
                if (($tk -match '"ok"\s*:\s*true') -or ($LASTEXITCODE -eq 0) -or ($tk -match '\[ok\]')) {
                    [Environment]::SetEnvironmentVariable("ANTHROPIC_BASE_URL", "http://127.0.0.1:$port", "User")
                    [Environment]::SetEnvironmentVariable("ANTHROPIC_AUTH_TOKEN", $secret, "User")
                    Ok "claude wired to ocproxy (user env vars ANTHROPIC_BASE_URL/AUTH_TOKEN set)"
                    Write-Host "      restart terminals -> agentcut Studio chat now works (free-lane via ocproxy)" -ForegroundColor DarkGray
                } else { Warn "client token add failed: $($tk.Trim())" }
            } else {
                Warn "ocproxy not installed - claude CLI installed but unwired. Tick 'ocproxy' too, then re-run setup."
            }
        }
        'codexdriver' {
            Step $o.label
            # 1. Codex CLI (free install)
            if (Test-Cmd codex) { Ok "codex CLI already present" }
            else {
                Info "installing Codex CLI (free install)..."
                try { npm install -g "@openai/codex" 2>&1 | Out-Null; Refresh-Path } catch {}
                if (Test-Cmd codex) { Ok "codex CLI installed" }
                else { Set-Status $o.id "fail" "codex CLI install failed - re-run to retry"; continue }
            }
            # 2. wire to ocproxy via config.toml (openai-compatible; ocproxy will translate formats natively soon)
            if (Test-Cmd ocproxy) {
                $port = Get-OCProxyPort
                $upList = Invoke-OCPlain @("upstream", "list")
                $upName = "freeai"
                if ($upList -match '(^|\s)freeai(\s|$)') { $upName = "freeai" }
                elseif ($upList -match '(^|\s)go(\s|$)') { $upName = "go" }
                else { Warn "no ocproxy upstream yet - add one first (freeai or go), then re-run setup" }
                $secret = [guid]::NewGuid().ToString("N")
                $tkArgs = @("token", "add", "codex-studio", $secret, "--upstream", $upName)
                if (Test-OCFlag "token" "protocol") { $tkArgs += @("--protocol", "openai") }
                $tk = Invoke-OCPlain $tkArgs
                if (($tk -match '"ok"\s*:\s*true') -or ($LASTEXITCODE -eq 0) -or ($tk -match '\[ok\]')) {
                    [Environment]::SetEnvironmentVariable("OCPROXY_API_KEY", $secret, "User")
                    $codexDir = "$env:USERPROFILE\.codex"
                    $toml = "$codexDir\config.toml"
                    if (Test-Path $toml) {
                        Warn "existing $toml found - NOT overwriting. Add manually:"
                        Write-Host '      model_provider = "ocproxy"' -ForegroundColor Yellow
                        Write-Host '      [model_providers.ocproxy]' -ForegroundColor Yellow
                        Write-Host "      name = `"ocproxy`"; base_url = `"http://127.0.0.1:$port/v1`"; env_key = `"OCPROXY_API_KEY`"" -ForegroundColor Yellow
                    } else {
                        New-Item -ItemType Directory -Force -Path $codexDir | Out-Null
                        @'
model_provider = "ocproxy"

[model_providers.ocproxy]
name = "ocproxy"
base_url = "http://127.0.0.1:PORT_PLACEHOLDER/v1"
env_key = "OCPROXY_API_KEY"
'@ -replace 'PORT_PLACEHOLDER', "$port" | Set-Content $toml -Encoding UTF8
                        Ok "codex wired to ocproxy ($toml + OCPROXY_API_KEY env, upstream '$upName')"
                        Write-Host "      restart terminals -> agentcut Studio chat works with codex (openai-compatible lane)" -ForegroundColor DarkGray
                    }
                } else { Warn "client token add failed: $($tk.Trim())" }
            } else {
                Warn "ocproxy not installed - codex CLI installed but unwired. Tick 'ocproxy' too, then re-run setup."
            }
        }
        'ocproxy' {
            Step $o.label
            $script:OcproxyWire = $null
            if (Test-Cmd ocproxy) {
                Set-Status $o.id "ok" (Get-OCProxyVersion)
            } else {
                Info "installing ocproxy release binary (no Bun needed)..."
                try {
                    $install = irm https://raw.githubusercontent.com/zamdevio/ocproxy/main/scripts/install.ps1
                    & ([scriptblock]::Create($install)) -Yes 2>&1 | ForEach-Object {
                        $t = ($_ -replace "`r", " ").Trim()
                        if ($t) { Write-Host "      $t" -ForegroundColor DarkGray }
                    }
                    Refresh-Path
                } catch { Warn "install.ps1 failed - will try npm (needs Bun)" }
                if (-not (Test-Cmd ocproxy)) {
                    try { npm install -g "@zamdevio/ocproxy" 2>&1 | Out-Null; Refresh-Path } catch {}
                }
            }
            if (Test-Cmd ocproxy) {
                $svc = Start-OCService
                if ($svc.ok) { Ok ("service on http://127.0.0.1:$($svc.port)  ($($svc.note))") }
                else { Warn "service: $($svc.note)" }
                $freeai = Read-Host "freeai.com API key (auto-creates ocproxy upstream + OpenCode client token - Enter to skip)"
                if ($freeai) {
                    try {
                        # feature-detect flags so new ocproxy versions can't break us
                        $upArgs = @("upstream", "add", "freeai", "--type", "openai")
                        if (Test-OCFlag "upstream" "base-url") { $upArgs += @("--base-url", "https://freeai.com/v1") }
                        elseif (Test-OCFlag "upstream" "url") { $upArgs += @("--url", "https://freeai.com/v1") }
                        else { Info "no base-url flag found - upstream will use the type default; verify in dashboard" }
                        $upArgs += @("--api-key", $freeai)
                        $up = Invoke-OCPlain $upArgs
                        if (-not (($up -match '"ok"\s*:\s*true') -or ($LASTEXITCODE -eq 0) -or ($up -match '\[ok\]'))) { throw ($up.Trim()) }
                        $secret = [guid]::NewGuid().ToString("N")
                        $tkArgs = @("token", "add", "vidagent-opencode", $secret)
                        if (Test-OCFlag "token" "upstream") { $tkArgs += @("--upstream", "freeai") }
                        if (Test-OCFlag "token" "protocol") { $tkArgs += @("--protocol", "openai") }
                        $tk = Invoke-OCPlain $tkArgs
                        if (-not (($tk -match '"ok"\s*:\s*true') -or ($LASTEXITCODE -eq 0) -or ($tk -match '\[ok\]'))) { throw ($tk.Trim()) }
                        $port = Get-OCProxyPort
                        $script:OcproxyWire = @{ url = "http://127.0.0.1:$port/v1"; key = $secret }
                        Ok "ocproxy upstream 'freeai' + client token 'vidagent-opencode' created"
                        Write-Host "      OpenCode will point at http://127.0.0.1:$port/v1 (client key auto-set)" -ForegroundColor DarkGray
                        Write-Host "      free-lane later: ocproxy upstream add go --type opencode-go --api-key <oc_sk_...>" -ForegroundColor DarkGray
                    } catch {
                        Warn "auto-wire failed: $($_.Exception.Message)"
                        Write-Host "      wire it in the dashboard (button 6) or see docs\ocproxy.md" -ForegroundColor Yellow
                    }
                } else {
                    Write-Host "      wire upstreams/tokens later in the dashboard (button 6) or docs\ocproxy.md" -ForegroundColor DarkGray
                }
                $pair = Invoke-OCPlain @("pair", "start")
                $plink = Get-OCPairLink $pair
                if ($plink.local) {
                    try { Start-Process $plink.local; Ok "dashboard opened: $($plink.local)" }
                    catch { Ok "dashboard link: $($plink.local)" }
                } else { Info "dashboard: http://127.0.0.1:$(Get-OCProxyPort)" }
            } else {
                Set-Status $o.id "fail" "could not install - re-run to retry (or npm i -g @zamdevio/ocproxy)"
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

# provider wiring: ocproxy auto-wire takes priority, then manual URL, then keep existing
if ($script:OcproxyWire) {
    $ans = Read-Host "Provider: press Enter to use ocproxy ($($script:OcproxyWire.url)), or type another base URL (Enter to keep existing/skip)"
    if ($ans) {
        $k = Read-Host "API key for that URL (Enter to keep existing)"
        $cfg = Set-OCProvider $cfg $ans $k
        if (Test-OCProxy $ans $k) { Ok "provider reachable" } else { Warn "provider not reachable now - edit config later" }
    } else {
        $cfg = Set-OCProvider $cfg $script:OcproxyWire.url $script:OcproxyWire.key
        Ok "OpenCode wired to ocproxy (client key auto-configured)"
    }
} else {
    $ocproxyUrl = Read-Host "LLM API base URL (ocproxy http://127.0.0.1:7410/v1, or your provider's direct URL - Enter to keep existing/skip)"
    if ($ocproxyUrl) {
        $k = Read-Host "API key (Enter to keep existing)"
        $cfg = Set-OCProvider $cfg $ocproxyUrl $k
        if (Test-OCProxy $ocproxyUrl $k) { Ok "provider reachable" } else { Warn "provider not reachable now - edit config later" }
    }
}

$null = Save-OCConfig $cfg
Copy-OCConfigToRepo $ROOT
try { & opencode mcp list 2>&1 | Out-Host } catch {}

# ---- done
$good = Show-Summary
if ($good) {
    Write-Host "Open OpenCode via launcher: TUI (3) / Web (4) / Desktop (5)." -ForegroundColor Green
}
