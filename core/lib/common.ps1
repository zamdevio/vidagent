# core/lib/common.ps1 - shared helpers. Dot-source from entry scripts.
# NOTE: functions like Set-Status append to $script:Report in the CALLER's scope.

function Set-Status($step, $status, $detail) {
    if (-not (Get-Variable -Name Report -Scope Script -ErrorAction SilentlyContinue)) {
        $script:Report = @()
    }
    $script:Report += [pscustomobject]@{ Step = $step; Status = $status; Detail = $detail }
    $c = @{ ok = "Green"; fixed = "Cyan"; warn = "Yellow"; fail = "Red"; skip = "DarkGray" }[$status]
    Write-Host ("  [{0}] {1} {2}" -f $status.ToUpper(), $step, $detail) -ForegroundColor $c
}

function Step($msg) { Write-Host "`n=== $msg ===" -ForegroundColor Cyan }
function Ok($m) { Write-Host "  [ok] $m" -ForegroundColor Green }
function Warn($m) { Write-Host "  [!!] $m" -ForegroundColor Yellow }
function Info($m) { Write-Host "  [..] $m" -ForegroundColor DarkGray }

function Refresh-Path {
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
                [System.Environment]::GetEnvironmentVariable("Path", "User")
}

function Test-Cmd($name) { Get-Command $name -ErrorAction SilentlyContinue }

function Ensure-UserPathEntry($p) {
    if (-not (Test-Path $p)) { return }
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($userPath -notlike "*$p*") {
        [Environment]::SetEnvironmentVariable("Path", "$userPath;$p", "User")
        Refresh-Path
        Write-Host "  [fix] added to user PATH: $p" -ForegroundColor Cyan
    }
}

function Remove-UserPathEntry($p) {
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($userPath -like "*$p*") {
        $new = ($userPath -split ';' | Where-Object { $_ -and $_.Trim('"') -ne $p }) -join ';'
        [Environment]::SetEnvironmentVariable("Path", $new, "User")
        Ok "removed from PATH: $p"
    }
}

# PSD1-safe path expansion: '~\foo' -> C:\Users\<you>\foo
function Expand-Home($p) {
    if ($p -like '~*') {
        return Join-Path $env:USERPROFILE $p.Substring(1).TrimStart('\', '/')
    }
    return $p
}

# ---- own-console hide/show (for GUI-first flows: no blank terminal behind forms) ----
# In Windows Terminal GetConsoleWindow returns NULL -> these safely no-op there.
try {
    Add-Type -Namespace Win -Name Con -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("kernel32.dll")] public static extern System.IntPtr GetConsoleWindow();
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr hWnd, int nCmdShow);
'@ -ErrorAction SilentlyContinue
} catch {}

function Hide-MyConsole {
    try {
        $h = [Win.Con]::GetConsoleWindow()
        if ($h -ne [System.IntPtr]::Zero) {
            $script:VidConsoleHwnd = $h
            [Win.Con]::ShowWindow($h, 0) | Out-Null   # SW_HIDE
        }
    } catch {}
}

function Show-MyConsole {
    try {
        $h = $script:VidConsoleHwnd
        if ($h -and $h -ne [System.IntPtr]::Zero) {
            [Win.Con]::ShowWindow($h, 9) | Out-Null   # SW_RESTORE
        }
    } catch {}
}

# NOTE: each entry script computes its own $ROOT = Split-Path -Parent $PSScriptRoot
# BEFORE dot-sourcing this library (do not rely on $PSScriptRoot inside lib functions -
# it resolves to the lib folder, not the repo root).

function Show-Summary {
    Step "SUMMARY"
    $script:Report | Format-Table -AutoSize
    $fails = $script:Report | Where-Object Status -eq "fail"
    if ($fails) {
        Write-Host "Some steps failed. Re-run setup - it retries only what is missing." -ForegroundColor Red
        return $false
    }
    Write-Host "ALL GOOD." -ForegroundColor Green
    return $true
}
