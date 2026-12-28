# core/lib/tools.ps1 - tool detection + install/repair primitives.

# Resolve a command; prefer .exe > .cmd/.bat; never .ps1 directly (cmd can't run it).
function Get-ToolExe($name) {
    $all = Get-Command $name -All -ErrorAction SilentlyContinue
    if (-not $all) { return $null }
    foreach ($ext in @(".exe", ".cmd", ".bat")) {
        $m = $all | Where-Object { $_.Source -and $_.Source.ToLower().EndsWith($ext) } | Select-Object -First 1
        if ($m) { return $m.Source }
    }
    $ps1 = $all | Where-Object { $_.Source -and $_.Source.ToLower().EndsWith(".ps1") } | Select-Object -First 1
    if ($ps1) { return "PS1::$($ps1.Source)" }
    return $all[0].Source
}

# Download with real progress (% + MB) - Invoke-WebRequest's progress is slow/broken in PS 5.1.
function Invoke-VidDownload {
    param([string]$Url, [string]$OutFile, [string]$Label = "download")
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
    Info "downloading $Label..."
    $req = [System.Net.HttpWebRequest]::Create($Url)
    $req.UserAgent = "vidagent"
    $req.AllowAutoRedirect = $true
    $resp = $req.GetResponse()
    $total = $resp.ContentLength
    $stream = $resp.GetResponseStream()
    $fs = [System.IO.File]::Create($OutFile)
    $buf = New-Object byte[] 65536
    $done = 0; $lastPct = -10
    try {
        while ($true) {
            $n = $stream.Read($buf, 0, $buf.Length)
            if ($n -le 0) { break }
            $fs.Write($buf, 0, $n); $done += $n
            if ($total -gt 0) {
                $pct = [int]($done * 100 / $total)
                if ($pct -ge ($lastPct + 5) -or $pct -eq 100) {
                    $lastPct = $pct
                    Write-Host ("      {0,3}%  {1:N0} / {2:N0} MB" -f $pct, ($done / 1MB), ($total / 1MB)) -ForegroundColor DarkGray
                }
            }
        }
    } finally {
        $fs.Close(); $stream.Close(); $resp.Close()
    }
    Ok "downloaded $Label"
}

# Generic installer executor (manifest-driven)
function Invoke-Installer($spec) {
    switch ($spec.type) {
        'winget' {
            winget install --id $spec.id -e --silent --accept-package-agreements --accept-source-agreements
        }
        'choco' {
            if (Test-Cmd choco) { choco install $spec.id -y --silent } else { throw "choco not available" }
        }
        'uvscript' {
            irm https://astral.sh/uv/install.ps1 | iex
        }
        'ffmpegzip' {
            $zip = "$env:TEMP\ffmpeg.zip"; $dest = "$env:LOCALAPPDATA\ffmpeg"
            Invoke-VidDownload "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip" $zip "ffmpeg (gyan.dev)"
            Expand-Archive $zip $dest -Force
            $bin = (Get-ChildItem "$dest" -Directory | Where-Object Name -like "ffmpeg-*" | Select-Object -First 1).FullName + "\bin"
            Ensure-UserPathEntry $bin
        }
        default { throw "unknown installer type: $($spec.type)" }
    }
}

# Ensure a tool exists + works; try installers in order. Returns $true when ready.
# $Force = reinstall even when present (ignores the healthy skip).
function Ensure-Tool($name, $verifyArgs, $installers, $force) {
    $c = Test-Cmd $name
    if ($c -and -not $force) {
        try {
            if ($verifyArgs) { & $c.Name $verifyArgs 2>$null | Out-Null }
            Set-Status $name "ok" "already installed"
            return $true
        } catch {}
    }
    if ($force -and $c) { Info "FORCE reinstall requested - reinstalling $name..." }
    foreach ($spec in $installers) {
        try {
            Invoke-Installer $spec
            Refresh-Path
            if (Test-Cmd $name) { Set-Status $name "fixed" "installed now"; return $true }
        } catch { Info "method failed ($($spec.type)), trying next..." }
    }
    if (Test-Cmd $name) { Set-Status $name "fixed" "installed (unverified)"; return $true }
    Set-Status $name "fail" "could not install - re-run to retry"
    return $false
}

# npm global tool: installs/repairs even if shim exists but package is broken.
# $Force = reinstall even when healthy (also upgrades in place).
function Ensure-NpmTool($name, $pkg, $setupArgs, $force) {
    $healthy = $false
    try { & $name --version 2>$null | Out-Null; $healthy = ($LASTEXITCODE -eq 0) } catch {}
    if ($healthy -and $force) {
        Info "FORCE reinstall requested - reinstalling $pkg..."
        $healthy = $false
    }
    if (-not $healthy) {
        Info "installing/repairing $pkg..."
        npm install -g $pkg 2>&1 | Out-Null
        Refresh-Path
    }
    try { & $name --version 2>$null | Out-Null; $healthy = ($LASTEXITCODE -eq 0) } catch {}
    if ($healthy) { Set-Status $name "ok" "ready" } else { Set-Status $name "fail" "npm install failed"; return $false }
    if ($setupArgs) { try { & $name @setupArgs 2>&1 | Out-Null } catch {} }
    return $true
}

function Get-OCVersion {
    try {
        # capture stderr too - some builds print the version there
        $out = (& opencode --version 2>&1 | Out-String)
        return $out.Trim()
    } catch { return $null }
}

function Test-OCIsV2($v) { return ($v -match '2\.\d+\.\d+') }
function Test-OCIsV1($v) { return ($v -match '1\.\d+\.\d+') }

# OpenCode V2 repair chain (each attempt's real error is captured and shown):
#   1. V1's built-in `opencode upgrade --major` (the route that already worked manually)
#   2. npm install with --allow-scripts flag
#   3. npm config allow-scripts + install
#   4. standalone binary zip
function Ensure-OpenCodeV2 {
    $script:OCLastError = ""
    $v = Get-OCVersion
    if (Test-OCIsV2 $v) { Set-Status "opencode v2" "ok" $v; return $true }

    if (Test-OCIsV1 $v) {
        Info "OpenCode V1 ($v) found - trying its built-in upgrade --major..."
        try {
            $out = (& opencode upgrade --major 2>&1 | Out-String)
            $script:OCLastError = ($out -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -Last 3) -join " | "
        } catch { $script:OCLastError = $_.Exception.Message }
        Refresh-Path
        $v = Get-OCVersion
        if (Test-OCIsV2 $v) { Set-Status "opencode v2" "fixed" "$v (via upgrade --major)"; return $true }
        Info "upgrade --major did not produce V2 - trying npm..."
    }

    $installed = $false
    # attempt 1: npm with allow-scripts flag
    try {
        $out = (npm install -g "@opencode/cli" --allow-scripts="@opencode/cli" 2>&1 | Out-String)
        Refresh-Path; $v = Get-OCVersion
        if (Test-OCIsV2 $v) { $installed = $true }
        else { $script:OCLastError = ($out -split "`r?`n" | Where-Object { $_ -match 'ERR|error' } | Select-Object -Last 3) -join " | " }
    } catch { $script:OCLastError = $_.Exception.Message }
    # attempt 2: npm config route
    if (-not $installed) {
        try {
            Info "retrying with npm allow-scripts config..."
            npm config set allow-scripts="@opencode/cli" --location=user 2>$null | Out-Null
            $out = (npm install -g "@opencode/cli" 2>&1 | Out-String)
            Refresh-Path; $v = Get-OCVersion
            if (Test-OCIsV2 $v) { $installed = $true }
            else { $script:OCLastError = ($out -split "`r?`n" | Where-Object { $_ -match 'ERR|error' } | Select-Object -Last 3) -join " | " }
        } catch { $script:OCLastError = $_.Exception.Message }
    }
    # attempt 3: standalone zip
    if (-not $installed) {
        try {
            Info "falling back to standalone binary..."
            $zip = "$env:TEMP\opencode-cli.zip"; $dest = "$env:LOCALAPPDATA\opencode-cli"
            Invoke-WebRequest "https://opencode.ai/update/api/latest/cli/opencode/opencode-windows-x64.zip" -OutFile $zip -UseBasicParsing
            Expand-Archive $zip $dest -Force
            $exe = Get-ChildItem $dest -Recurse -Filter "opencode.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($exe -and $exe.DirectoryName -ne $dest) { Copy-Item $exe.FullName "$dest\opencode.exe" -Force }
            Ensure-UserPathEntry $dest
            $v = Get-OCVersion
            if (Test-OCIsV2 $v) { $installed = $true }
        } catch { $script:OCLastError = $_.Exception.Message }
    }

    if ($installed) { Set-Status "opencode v2" "fixed" $v; return $true }
    Set-Status "opencode v2" "fail" "all attempts failed - real error below"
    Write-Host "  [??] last error: $($script:OCLastError)" -ForegroundColor Yellow
    Write-Host "  [??] npm registry in use: $(npm config get registry 2>$null)" -ForegroundColor Yellow
    Write-Host "  [??] 'opencode --version' currently reports: $(Get-OCVersion)" -ForegroundColor Yellow
    return $false
}

function Find-DesktopApp {
    # find the GUI exe - exclude bundled helpers (cli/crashpad/updater/uninstall shims)
    $cands = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Filter "OpenCode*.exe" -Recurse -ErrorAction SilentlyContinue |
             Where-Object { $_.Name -notmatch 'cli|crashpad|updater|uninstall' }
    if (-not $cands) {
        $cands = Get-ChildItem "$env:ProgramFiles" -Filter "OpenCode*.exe" -Recurse -ErrorAction SilentlyContinue |
                 Where-Object { $_.Name -notmatch 'cli|crashpad|updater|uninstall' }
    }
    $gui = $cands | Where-Object { $_.Name -ieq 'OpenCode.exe' -or $_.Name -like 'OpenCode Desktop*' } | Select-Object -First 1
    if ($gui) { return $gui.FullName }
    return ($cands | Select-Object -First 1).FullName
}

# cuthol MCP command: node + absolute mcp_bin.js when present (cmd shims can fail to spawn)
function Get-CutholMcpCommand {
    $bin = "$env:APPDATA\npm\node_modules\cuthol\dist\mcp_bin.js"
    if (Test-Path $bin) { return @("node", $bin) }
    return @("cmd", "/c", "cuthol", "mcp")
}

# Is an uninstallable item (manifest apps/data entry) present on this PC?
# Used by the uninstall picker (only offer what exists) and the removal loop (skip guard).
# Probes: explicit paths -> command -> registry uninstall entry. Anything else: NOT present.
function Test-ItemPresent($e) {
    if ($e.paths) {
        $any = @($e.paths | ForEach-Object { Test-Path (Expand-Home $_) }) -contains $true
        if ($any) { return $true }
    }
    if ($e.checkCmd -and (Test-Cmd $e.checkCmd)) { return $true }
    if ($e.regMatch) {
        $found = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
                               'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
                               'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue |
                 ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue } |
                 Where-Object { $_.DisplayName -like "*$($e.regMatch)*" }
        if ($found) { return $true }
    }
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
        default         { return $false }   # no probe matched = NOT installed (was: truthy-array bug)
    }
}
