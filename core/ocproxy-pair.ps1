# core/ocproxy-pair.ps1 - start the ocproxy service, create a dashboard pairing link,
# auto-open the browser, with a copy/open fallback dialog if the browser fails.
$ErrorActionPreference = "Continue"
try { $host.UI.RawUI.WindowTitle = "vidagent ocproxy" } catch {}
$ROOT = Split-Path -Parent $PSScriptRoot
Set-Location $env:TEMP

. (Join-Path $PSScriptRoot "lib\common.ps1")
. (Join-Path $PSScriptRoot "lib\tools.ps1")
. (Join-Path $PSScriptRoot "lib\gui.ps1")

Write-Host "=== vidagent ocproxy - service + dashboard pairing ===" -ForegroundColor Cyan

if (-not (Test-Cmd ocproxy)) {
    Warn "ocproxy is not installed."
    Write-Host "Run setup (launcher button 1) and tick 'ocproxy', or: npm i -g @zamdevio/ocproxy" -ForegroundColor Yellow
    exit 1
}

# service up?
$st = (& ocproxy service status 2>&1 | Out-String)
if ($st -match 'http://127\.0\.0\.1') {
    Ok "service already running"
} else {
    Info "starting ocproxy service..."
    & ocproxy service start 2>&1 | Out-Host
}

# pairing link
Info "creating dashboard pairing link..."
$pair = (& ocproxy pair start 2>&1 | Out-String)
Write-Host $pair.Trim() -ForegroundColor DarkGray
$m = [regex]::Match($pair, 'https?://\S+')
if (-not $m.Success) {
    $m2 = [regex]::Match($st, 'http://127\.0\.0\.1:\d+')
    if ($m2.Success) { Ok "no remote pairing - dashboard is local: $($m2.Value)" }
    else { Warn "no link found - run 'ocproxy pair start' manually" }
    exit 0
}
$link = $m.Value.Trim('.', ' ', '"')

# try browser, fall back to a copy/open dialog
$opened = $false
try { Start-Process $link; $opened = $true; Ok "browser opened: $link" } catch {}
if (-not $opened) {
    try {
        $f = New-Form "ocproxy dashboard" 560 190
        $f.Controls.Add((New-Label "Open this pairing link in your browser:" 20 15))
        $tb = New-Object System.Windows.Forms.TextBox
        $tb.Text = $link; $tb.Location = New-Object System.Drawing.Point(20, 42)
        $tb.Size = New-Object System.Drawing.Size(500, 24); $tb.ReadOnly = $true
        $f.Controls.Add($tb)
        $bOpen = New-Button "Open browser" 20 80 150 ([System.Drawing.Color]::FromArgb(220, 230, 250))
        $bOpen.Add_Click({ Start-Process $script:PairLink })
        $f.Controls.Add($bOpen)
        $bCopy = New-Button "Copy link" 185 80 150 ([System.Drawing.Color]::FromArgb(220, 245, 220))
        $bCopy.Add_Click({ [System.Windows.Forms.Clipboard]::SetText($script:PairLink) })
        $f.Controls.Add($bCopy)
        $script:PairLink = $link
        [void]$f.ShowDialog()
    } catch { Write-Host "  [!!] link: $link" -ForegroundColor Yellow }
}

Ok "dashboard local URL: http://127.0.0.1:7410 (default port)"
Write-Host "From the dashboard you can add upstreams (freeai.com, OpenCode free-lane),"
Write-Host "mint client tokens for OpenCode / Claude Code / Codex, and inspect requests."
