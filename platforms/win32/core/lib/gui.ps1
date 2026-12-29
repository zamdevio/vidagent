# core/lib/gui.ps1 - WinForms helpers shared by setup/uninstall/launcher.

Add-Type -AssemblyName System.Windows.Forms -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.Drawing -ErrorAction SilentlyContinue

function New-Form($title, $w, $h) {
    $f = New-Object System.Windows.Forms.Form
    $f.Text = $title
    $f.Size = New-Object System.Drawing.Size($w, $h)
    $f.StartPosition = "CenterScreen"
    $f.FormBorderStyle = "FixedDialog"
    $f.MaximizeBox = $false
    return $f
}

function New-Label($text, $x, $y) {
    $l = New-Object System.Windows.Forms.Label
    $l.Text = $text; $l.Location = New-Object System.Drawing.Point($x, $y); $l.AutoSize = $true
    return $l
}

function New-CheckBox($text, $x, $y, $checked, $enabled) {
    $cb = New-Object System.Windows.Forms.CheckBox
    $cb.Text = $text; $cb.Location = New-Object System.Drawing.Point($x, $y); $cb.AutoSize = $true
    $cb.Checked = [bool]$checked
    if ($enabled -eq $false) { $cb.Enabled = $false }
    return $cb
}

function New-Button($text, $x, $y, $w, $backColor) {
    $b = New-Object System.Windows.Forms.Button
    $b.Text = $text; $b.Location = New-Object System.Drawing.Point($x, $y)
    $b.Size = New-Object System.Drawing.Size($w, 36)
    if ($backColor) { $b.BackColor = $backColor }
    $b.FlatStyle = "Flat"
    $b.Font = New-Object System.Drawing.Font("Segoe UI", 10)
    return $b
}

# Checkbox chooser. $items: array of @{ id; label; default }. Returns @{ id = bool } or $null on cancel.
# Uses $script:-scoped vars because WinForms handlers run OUTSIDE the function scope later.
function Show-ComponentChooser($items, $title, $infoText) {
    try {
        $h = 110 + ($items.Count * 28) + 60
        $script:chooserForm = New-Form $title 520 $h
        $script:chooserForm.Controls.Add((New-Label $infoText 20 12))
        $script:chooserBoxes = @{}
        $y = 40
        foreach ($it in $items) {
            $label = $it.label
            if ($it.enabled -eq $false) { $label = "$label  (not detected on this PC)" }
            $cb = New-CheckBox $label 25 $y $it.default ($it.enabled -ne $false)
            $script:chooserForm.Controls.Add($cb); $script:chooserBoxes[$it.id] = $cb; $y += 28
        }
        $btnOk = New-Button "Continue" 25 ($y + 10) 200 ([System.Drawing.Color]::FromArgb(220, 245, 220))
        $btnOk.Add_Click({
            $script:chooserForm.DialogResult = [System.Windows.Forms.DialogResult]::OK
            $script:chooserForm.Close()
        })
        $script:chooserForm.Controls.Add($btnOk)
        $cancelBtn = New-Object System.Windows.Forms.Button
        $script:chooserForm.CancelButton = $cancelBtn
        $cancelBtn.Add_Click({
            $script:chooserForm.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
            $script:chooserForm.Close()
        })
        if ($script:chooserForm.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { return $null }
        $result = @{}
        foreach ($k in $script:chooserBoxes.Keys) { $result[$k] = $script:chooserBoxes[$k].Checked }
        return $result
    } catch { return $null }
}

function Show-Missing($name) {
    [System.Windows.Forms.MessageBox]::Show(
        "'$name' is not installed yet.`n`nClick '1. Run setup / repair' first, then try again.",
        "Not installed", "OK", "Warning") | Out-Null
}

function Show-ConfirmRemove($names) {
    $r = [System.Windows.Forms.MessageBox]::Show(
        "You are about to REMOVE:`n`n$($names -join "`n")`n`nThis cannot be undone. Continue?",
        "Confirm removal", "YesNo", "Warning")
    return ($r -eq [System.Windows.Forms.DialogResult]::Yes)
}

function Show-ConfirmYes($text, $title) {
    $r = [System.Windows.Forms.MessageBox]::Show($text, $title, "YesNo", "Warning")
    return ($r -eq [System.Windows.Forms.DialogResult]::Yes)
}
