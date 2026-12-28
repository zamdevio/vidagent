# core/lib/config.ps1 - OpenCode config read/write/migrate (V2 shape: mcp.servers).

function Get-OCConfigPath {
    return "$env:USERPROFILE\.config\opencode\opencode.json"
}

function Read-OCConfig {
    $p = Get-OCConfigPath
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $p) | Out-Null
    if (Test-Path $p) {
        try { return Get-Content $p -Raw | ConvertFrom-Json } catch { return [pscustomobject]@{} }
    }
    return [pscustomobject]@{}
}

function Save-OCConfig($cfg) {
    $p = Get-OCConfigPath
    $cfg | ConvertTo-Json -Depth 12 | Set-Content $p -Encoding UTF8
    Ok "config written: $p"
    return $p
}

# $mcpSpecs: array of @{ id; command; env } - built from components.psd1 for KEPT components.
# Removes V1-style mcp.<name> entries and servers not in the kept list (self-heal).
function Update-OCMcp($cfg, $mcpSpecs) {
    if (-not $cfg.mcp) { $cfg | Add-Member -NotePropertyName mcp -NotePropertyValue ([pscustomobject]@{}) -Force }

    # remove V1-style direct entries (V2 wants mcp.servers.<name>)
    foreach ($n in @("cuthol", "agentcut", "kinocut", "yabbe")) {
        $prop = $cfg.mcp.PSObject.Properties[$n]
        if ($prop) { $cfg.mcp.PSObject.Properties.Remove($n) }
    }
    if (-not $cfg.mcp.PSObject.Properties["servers"]) {
        $cfg.mcp | Add-Member -NotePropertyName servers -NotePropertyValue ([pscustomobject]@{}) -Force
    }
    $servers = $cfg.mcp.servers

    # drop servers that are no longer selected
    $keptIds = @($mcpSpecs | ForEach-Object id)
    foreach ($existing in @($servers.PSObject.Properties.Name)) {
        if ($keptIds -notcontains $existing) { $servers.PSObject.Properties.Remove($existing) }
    }

    foreach ($spec in $mcpSpecs) {
        $entry = [pscustomobject]@{ type = "local"; command = $spec.command }
        if ($spec.env) {
            $envObj = [pscustomobject]@{}
            foreach ($k in $spec.env.Keys) { $envObj | Add-Member -NotePropertyName $k -NotePropertyValue $spec.env[$k] -Force }
            $entry | Add-Member -NotePropertyName environment -NotePropertyValue $envObj -Force
        }
        $servers | Add-Member -NotePropertyName $spec.id -NotePropertyValue $entry -Force
    }
    return $cfg
}

function Set-OCProvider($cfg, $url, $key) {
    if (-not $cfg.provider) { $cfg | Add-Member -NotePropertyName provider -NotePropertyValue ([pscustomobject]@{}) -Force }
    $prov = $cfg.provider
    if (-not $prov.PSObject.Properties["openai"]) { $prov | Add-Member -NotePropertyName openai -NotePropertyValue ([pscustomobject]@{}) -Force }
    $prov.openai | Add-Member -NotePropertyName baseURL -NotePropertyValue $url -Force
    if ($key) { $prov.openai | Add-Member -NotePropertyName apiKey -NotePropertyValue $key -Force }
    return $cfg
}

function Test-OCProxy($url, $key) {
    try {
        Invoke-RestMethod -Uri "$url/models" -Headers @{ Authorization = "Bearer $key" } -TimeoutSec 10 | Out-Null
        return $true
    } catch { return $false }
}

function Copy-OCConfigToRepo($ROOT) {
    $src = Get-OCConfigPath
    if (Test-Path $src) {
        Copy-Item $src (Join-Path $ROOT "config\opencode.json") -Force -ErrorAction SilentlyContinue
    }
}
