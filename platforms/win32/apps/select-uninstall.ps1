# apps/select-uninstall.ps1 - PHASE 1 (runs headless: smart picker GUI only, NO terminal).
# Detected items are pre-checked; undetected ones are disabled. On Continue: PHASE 2 (logs).
$ErrorActionPreference = "Continue"
$ROOT = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot "..\core\lib\common.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\tools.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\gui.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\terminal.ps1")

$M = Import-PowerShellDataFile (Join-Path $ROOT "config\components.psd1")
if (-not $M) { exit 1 }

try {
    $items = @()
    foreach ($e in @($M.apps) + @($M.data)) {
        $present = Test-ItemPresent $e
        $items += @{ id = $e.id; label = $e.label; default = $present; enabled = $present }
    }
    $chosen = Show-ComponentChooser $items "vidagent uninstall - choose what to remove" `
        "Detected items are pre-checked. Undetected ones show as not available:"
    if ($null -eq $chosen) { exit 0 }

    $file = Join-Path $env:TEMP "vidagent-uninstall-choices.json"
    $chosen | ConvertTo-Json | Set-Content $file -Encoding UTF8
    Open-InTerminal "vidagent uninstall" "& '$ROOT\core\uninstall.ps1' -ChoicesFile '$file'"
} catch {
    [System.Windows.Forms.MessageBox]::Show(
        "Picker failed: $($_.Exception.Message)", "vidagent uninstall", "OK", "Error") | Out-Null
}
