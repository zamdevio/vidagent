# core/ocproxy-pair.ps1 - start the ocproxy service (port-aware), create a dashboard
# pairing link, open the LOCAL link (it carries the session token the dashboard needs).
$ErrorActionPreference = "Continue"
try { $host.UI.RawUI.WindowTitle = "vidagent ocproxy" } catch {}
$ROOT = Split-Path -Parent $PSScriptRoot
Set-Location $env:TEMP

. (Join-Path $PSScriptRoot "lib\common.ps1")
. (Join-Path $PSScriptRoot "lib\tools.ps1")
. (Join-Path $PSScriptRoot "lib\gui.ps1")
. (Join-Path $PSScriptRoot "lib\ocproxy.ps1")

if (-not (Test-Cmd ocproxy)) {
    Warn "ocproxy is not installed."
    Write-Host "Run setup (launcher button 1) and tick 'ocproxy', or: npm i -g @zamdevio/ocproxy" -ForegroundColor Yellow
    exit 1
}

Write-Host "Opening ocproxy dashboard..." -ForegroundColor Cyan

$svc = Start-OCService
if ($svc.ok) { Ok ("service: http://127.0.0.1:" + $svc.port + "  (" + $svc.note + ")") }
else { Warn ("service: " + $svc.note) }

Info "creating dashboard pairing link (links work once, expire in ~5 mins)..."
$pair = Invoke-OCPlain @("pair", "start")
$link = Get-OCPairLink $pair

if ($link.local) {
    Ok "pairing link ready (includes the session token - without it the dashboard stays locked)"
    $opened = $false
    try { Start-Process $link.local; $opened = $true; Ok ("browser opened: " + $link.local) } catch {}
    if (-not $opened) {
        try {
            $script:PairLink = $link.local
            $f = New-Form "ocproxy dashboard" 640 190
            $f.Controls.Add((New-Label "Open this pairing link in your browser (token included):" 20 15))
            $tb = New-Object System.Windows.Forms.TextBox
            $tb.Text = $link.local; $tb.Location = New-Object System.Drawing.Point(20, 42)
            $tb.Size = New-Object System.Drawing.Size(580, 24); $tb.ReadOnly = $true
            $f.Controls.Add($tb)
            $bOpen = New-Button "Open browser" 20 80 150 ([System.Drawing.Color]::FromArgb(220, 230, 250))
            $bOpen.Add_Click({ Start-Process $script:PairLink })
            $f.Controls.Add($bOpen)
            $bCopy = New-Button "Copy link" 185 80 150 ([System.Drawing.Color]::FromArgb(220, 245, 220))
            $bCopy.Add_Click({ [System.Windows.Forms.Clipboard]::SetText($script:PairLink) })
            $f.Controls.Add($bCopy)
            [void]$f.ShowDialog()
        } catch { Write-Host "  [!!] link: $($link.local)" -ForegroundColor Yellow }
    }
    if ($link.tailnet) { Info "tailnet link (phone/other devices): $($link.tailnet)" }
} else {
    Warn "no pairing link in output - raw output below:"
    Write-Host $pair.Trim() -ForegroundColor DarkGray
}

$port = Get-OCProxyPort
Ok "dashboard base: http://127.0.0.1:$port  (login requires a fresh pair link token)"
Write-Host "From the dashboard: add upstreams (freeai.com, OpenCode free-lane), mint client tokens"
Write-Host "for OpenCode / Claude Code / Codex, and inspect live requests."
