# apps/select-setup.ps1 - PHASE 1 (runs headless: chooser GUI only, NO terminal).
# On Continue: saves choices to a JSON file and opens PHASE 2 (visible log console).
param([switch]$All)
$ErrorActionPreference = "Continue"
$ROOT = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot "..\core\lib\common.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\tools.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\gui.ps1")
. (Join-Path $PSScriptRoot "..\core\lib\terminal.ps1")

$M = Import-PowerShellDataFile (Join-Path $ROOT "config\components.psd1")
if (-not $M) { exit 1 }

if ($All) {
    Open-InTerminal "vidagent setup" "& '$ROOT\core\setup.ps1' -All"
    exit 0
}

try {
    $items = foreach ($o in $M.optional) {
        @{ id = $o.id; label = $o.label; default = [bool]$o.default }
    }
    $items += @{ id = '__force'; label = 'Force reinstall everything (ignore existing installs)'; default = $false }
    $coreLabels = ($M.core | ForEach-Object label) -join ', '
    $chosen = Show-ComponentChooser $items "vidagent setup - choose components" `
        "Required core (always installed): $coreLabels"
    if ($null -eq $chosen) { exit 0 }   # cancel: nothing ever appeared, nothing will

    $file = Join-Path $env:TEMP "vidagent-setup-choices.json"
    $chosen | ConvertTo-Json | Set-Content $file -Encoding UTF8
    Open-InTerminal "vidagent setup" "& '$ROOT\core\setup.ps1' -ChoicesFile '$file'"
} catch {
    [System.Windows.Forms.MessageBox]::Show(
        "Chooser failed: $($_.Exception.Message)", "vidagent setup", "OK", "Error") | Out-Null
}
