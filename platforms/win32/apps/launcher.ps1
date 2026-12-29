# apps/launcher.ps1 - GUI hub. Double-click launcher.bat at repo root.
$ROOT = Split-Path -Parent $PSScriptRoot   # apps/ -> repo root (BEFORE lib load)
. (Join-Path $PSScriptRoot "..\core\lib\common.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\tools.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\gui.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\terminal.ps1")

Hide-MyConsole   # launcher is pure GUI - never show a console behind it

$form = New-Form "vidagent" 460 787
$titleLbl = New-Label "vidagent launcher" 20 15
$titleLbl.Font = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($titleLbl)
$form.Controls.Add((New-Label "Free local video editing with AI agents" 22 45))

$y = 80
function AddBtn($text, $action, $color) {
    $b = New-Object System.Windows.Forms.Button
    $b.Text = $text
    $b.Size = New-Object System.Drawing.Size(400, 42)
    $b.Location = New-Object System.Drawing.Point(20, $script:y)
    $b.BackColor = $color
    $b.FlatStyle = "Flat"
    $b.Font = New-Object System.Drawing.Font("Segoe UI", 10)
    $b.Add_Click($action)
    $form.Controls.Add($b)
    $script:y += 52
}

$green = [System.Drawing.Color]::FromArgb(220, 245, 220)
$blue  = [System.Drawing.Color]::FromArgb(220, 230, 250)
$gray  = [System.Drawing.Color]::FromArgb(235, 235, 235)
$red   = [System.Drawing.Color]::FromArgb(250, 225, 225)
$teal  = [System.Drawing.Color]::FromArgb(220, 245, 245)

# Headless phase-1 launchers: ONLY the GUI appears; the log console opens after Continue.
function Start-HiddenSelect($script) {
    Start-Process powershell -WindowStyle Hidden -ArgumentList `
        "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$script`""
}

AddBtn "1. Run setup / repair (choose components)" {
    Start-HiddenSelect "$ROOT\apps\select-setup.ps1"
} $green

AddBtn "2. Open agentcut Studio (visual timeline)" {
    Start-Tool "agentcut" "" $false
} $blue

AddBtn "3. OpenCode TUI (terminal tab)" {
    if (-not (Get-ToolExe "opencode")) { Show-Missing "opencode"; return }
    Open-InTerminal "OpenCode TUI" "opencode"
} $blue

AddBtn "4. OpenCode Web UI (browser)" {
    Start-OpenCodeWebUI
} $blue

AddBtn "5. OpenCode Desktop app (GUI)" {
    $desk = Find-DesktopApp
    if ($desk) { Start-Process $desk }
    else { Show-Missing "OpenCode Desktop (select it in setup - button 1)" }
} $blue

AddBtn "6. ocproxy dashboard (service + pair)" {
    Open-InTerminal "vidagent ocproxy" "& '$ROOT\core\ocproxy-pair.ps1'"
} $blue

AddBtn "7. Health check (doctor)" {
    Open-InTerminal "vidagent doctor" "& '$ROOT\core\doctor.ps1'"
} $gray

AddBtn "8. Uninstall / clean up" {
    Start-HiddenSelect "$ROOT\apps\select-uninstall.ps1"
} $red

AddBtn "9. Open config folder" {
    Start-Process explorer "$env:USERPROFILE\.config\opencode"
} $gray

AddBtn "10. How-to + example videos (docs)" {
    Start-Process notepad (Join-Path $ROOT "docs\how-to-use.md")
} $gray

AddBtn "11. Update tools (pull latest upstream)" {
    Open-InTerminal "vidagent update" "& '$ROOT\core\update.ps1'"
} $teal

AddBtn "12. Upgrade vidagent itself (self-update)" {
    Open-InTerminal "vidagent upgrade" "& '$ROOT\core\upgrade.ps1'"
} $teal

$status = New-Label "OpenCode: TUI (3) / Web (4) / Desktop (5). Setup+Uninstall: GUI first, log after Continue." 22 742
$status.ForeColor = [System.Drawing.Color]::Gray
$form.Controls.Add($status)

[void]$form.ShowDialog()
