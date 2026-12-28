# core/lib/ocproxy.ps1 - ocproxy helpers.
# - Plain text capture via cmd (PS 5.1 turns native stderr into ugly ErrorRecords otherwise)
# - Feature detection: flags are checked against `ocproxy help <group>` so new CLI versions
#   can't break us with "unknown flag" errors
# - Port handling: port-busy -> move via the OFFICIAL `config set port` (no hacks)
# - Pair link parsing: the dashboard only opens with the ?pair= session token,
#   and pair start can emit LOCAL + TAILNET links - we prefer LOCAL for the browser.

function Invoke-OCPlain {
    param([string[]]$OCArgs)
    $line = (@("ocproxy") + $OCArgs) -join " "
    return (cmd /d /c "$line 2>&1" | Out-String)
}

function Test-OCFlag {
    param([string]$Group, [string]$Flag)
    $h = Invoke-OCPlain @("help", $Group)
    return ($h -match [regex]::Escape($Flag))
}

function Get-OCProxyPort {
    $out = Invoke-OCPlain @("config", "get", "port")
    if ($out -match '(\d{2,5})') { return [int]$Matches[1] }
    return 7410
}

function Test-TCPPortFree {
    param([int]$Port)
    try {
        $l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
        $l.Start(); $l.Stop(); return $true
    } catch { return $false }
}

function Find-FreeOCProxyPort {
    param([int]$Preferred = 7410)
    for ($p = $Preferred; $p -lt ($Preferred + 10); $p++) {
        if (Test-TCPPortFree $p) { return $p }
    }
    return $null
}

# Robust service start. On port-busy / startup-exit: pick a free port, set it with the
# official `config set port`, and start again. Returns @{ ok; port; note }.
function Start-OCService {
    $st = Invoke-OCPlain @("service", "status")
    if ($st -match 'http://127\.0\.0\.1:(\d+)') {
        return @{ ok = $true; port = [int]$Matches[1]; note = "already running" }
    }
    $out = Invoke-OCPlain @("service", "start")
    if ($out -match 'http://127\.0\.0\.1:(\d+)') {
        return @{ ok = $true; port = [int]$Matches[1]; note = "started" }
    }
    if ($out -match 'exited during startup' -or $out -match 'in use' -or $out -match 'busy') {
        $busy = Get-OCProxyPort
        $free = Find-FreeOCProxyPort $busy
        if (-not $free) { return @{ ok = $false; note = "no free port found near $busy" } }
        [void](Invoke-OCPlain @("config", "set", "port", "$free"))
        $out2 = Invoke-OCPlain @("service", "start")
        if ($out2 -match 'http://127\.0\.0\.1:(\d+)') {
            return @{ ok = $true; port = [int]$Matches[1]; note = "port moved $busy -> $free via config set" }
        }
        return @{ ok = $false; note = ($out2.Trim()) }
    }
    return @{ ok = $false; note = ($out.Trim()) }
}

# Parse `pair start` output. Returns @{ local; tailnet } - local carries the ?pair= token.
function Get-OCPairLink {
    param([string]$Text)
    $local = [regex]::Match($Text, 'local\s+(https?://127\.0\.0\.1:\d+/\?pair=\S+)')
    $tail = [regex]::Match($Text, 'tailnet\s+(https?://\S+)')
    $t = $null; if ($tail.Success) { $t = $tail.Groups[1].Value.Trim() }
    if ($local.Success) { return @{ local = $local.Groups[1].Value.Trim(); tailnet = $t } }
    $anyPair = [regex]::Match($Text, 'https?://\S+\?pair=\S+')
    if ($anyPair.Success) { return @{ local = $anyPair.Value.Trim(); tailnet = $t } }
    return @{ local = $null; tailnet = $t }
}

# Version extraction with graceful fallback: try the `version` COMMAND, then --version,
# then extract any semver from the output; if nothing parses, print the first line
# as-is (compacted) instead of dumping the whole usage text.
function Get-OCProxyVersion {
    $raw = Invoke-OCPlain @("version")
    if ($raw -match '(\d+\.\d+\.\d+)') { return "ocproxy $($Matches[1])" }
    $raw2 = try { (& ocproxy --version 2>&1 | Out-String).Trim() } catch { "" }
    if ($raw2 -match '(\d+\.\d+\.\d+)') { return "ocproxy $($Matches[1])" }
    $line = ($raw2 -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -First 1)
    if (-not $line) { $line = ($raw -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -First 1) }
    if ($line) {
        $line = $line.Trim()
        if ($line.Length -gt 80) { $line = $line.Substring(0, 77) + "..." }
        return $line
    }
    return "ocproxy (version unknown)"
}
