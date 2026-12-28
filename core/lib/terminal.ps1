# core/lib/terminal.ps1 - launching tools without window spam.
# Uses Windows Terminal TABS when available (attaches to existing window), falls back to powershell.

# Open a PowerShell command in a VISIBLE console window (for phase-2 logs etc.).
# We deliberately do NOT use `wt -w 0` anymore: launching it from a hidden, console-less
# parent made the terminal app's single-instance handshake close the WHOLE app (bug we hit).
# Instead we rely on Windows 11 default-terminal handoff: a new console from a console-less
# parent is hosted by the user's default terminal (a WT tab) automatically.
function Open-InTerminal($tabTitle, $psCommand) {
    $cmd = "try { `$host.UI.RawUI.WindowTitle = '$tabTitle' } catch {}; $psCommand"
    $b64 = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
    Start-Process powershell -ArgumentList "-NoExit", "-EncodedCommand", $b64
}

# Launch a CLI tool (agentcut etc.) resolving .exe > .cmd > .ps1 safely.
function Start-Tool($name, $argList, $keepOpen) {
    $src = Get-ToolExe $name
    if (-not $src) { Show-Missing $name; return }
    $flag = if ($keepOpen) { "/k" } else { "/c" }
    if ($src -like "PS1::*") {
        $f = $src.Substring(6)
        Open-InTerminal $name "-NoProfile -ExecutionPolicy Bypass -File `"$f`" $argList"
    } else {
        Start-Process cmd.exe -ArgumentList "$flag `"$src`" $argList"
    }
}

# OpenCode Web UI: run `opencode pair` in a hidden process, poll for the one-time link.
function Start-OpenCodeWebUI {
    if (-not (Get-ToolExe "opencode")) { Show-Missing "opencode"; return }
    $pairFile = "$env:TEMP\vidagent-pair.txt"
    Remove-Item $pairFile -ErrorAction SilentlyContinue
    Start-Process powershell -WindowStyle Hidden -ArgumentList "-Command", "opencode pair 2>&1 | Out-File -FilePath '$pairFile' -Encoding utf8"
    $link = $null
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 500
        [System.Windows.Forms.Application]::DoEvents()
        if (Test-Path $pairFile) {
            $m = [regex]::Match((Get-Content $pairFile -Raw -ErrorAction SilentlyContinue), 'http://127\.0\.0\.1:\d+/auth/connect/\S+')
            if ($m.Success) { $link = $m.Value; break }
        }
    }
    if ($link) { Start-Process $link }
    else {
        [System.Windows.Forms.MessageBox]::Show("Could not get a pair link (timed out).`n`nMake sure OpenCode V2 is installed - run setup if needed.", "OpenCode Web UI") | Out-Null
    }
}
