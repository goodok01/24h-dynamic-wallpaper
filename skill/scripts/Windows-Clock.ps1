#requires -Version 5.1
# Windows 10 / 11. Run with Windows PowerShell from a trusted local folder.
# This script applies one desktop picture. It does not change the fit mode.
[CmdletBinding(DefaultParameterSetName='Help')]
param(
    [Parameter(ParameterSetName='Help')]    [switch]$Help,
    [Parameter(ParameterSetName='Once')]    [switch]$Once,
    [Parameter(ParameterSetName='Install')] [switch]$Install,
    [Parameter(ParameterSetName='Remove')]  [switch]$Remove,
    [Parameter(ParameterSetName='Tick', DontShow=$true)] [switch]$Tick
)

$ErrorActionPreference = 'Stop'
if (-not ($Once -or $Install -or $Remove -or $Tick)) {
    @'
24-hour wallpaper for Windows 10 and 11
Extract the package to a trusted local folder writable only by you.
Keep Windows-Clock.ps1 and frames\HHMM.jpg together. Use Picture mode.
Run one of these commands from that folder in Windows PowerShell.

  .\Windows-Clock.ps1 -Once     Change the desktop once, without a backup.
  .\Windows-Clock.ps1 -Install  Save the current picture and switch on login
                               and every minute while signed in.
  .\Windows-Clock.ps1 -Remove   Remove the task before moving the folder.
                               Restore the previous local picture if possible.

Use only one installed pack per account. Slideshows, Spotlight, themes and
per-monitor arrangements cannot be restored. Keep existing system policies.
'@
    return
}
if ($env:OS -ne 'Windows_NT') { throw 'Windows is required.' }

$frames = Join-Path $PSScriptRoot 'frames'
$pattern = '^(?:[01][0-9]|2[0-3])[0-5][0-9]\.jpg$'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$taskName = '24h-Dynamic-Wallpaper-' + $identity.User.Value
$engine = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$arguments = '-NoProfile -NonInteractive -NoLogo -WindowStyle Hidden -File "' + $PSCommandPath + '" -Tick'
$statePath = Join-Path $env:LOCALAPPDATA '24h-Dynamic-Wallpaper.json'

function Get-ClockPicture {
    $files = @(Get-ChildItem -LiteralPath $frames -File |
        Where-Object { $_.Name -match $pattern } | Sort-Object Name)
    if (-not $files.Count) { throw 'Expected JPEG pictures named frames\HHMM.jpg.' }
    $now = Get-Date
    $slot = 100 * $now.Hour + $now.Minute
    # Before the first frame, use the last frame from the previous day.
    $chosen = $files[-1]
    foreach ($file in $files) {
        if ([int]$file.BaseName -gt $slot) { break }
        $chosen = $file
    }
    return $chosen.FullName
}

function Get-DesktopPicture {
    # Read only. Use the desktop API below to make changes.
    return [string][Microsoft.Win32.Registry]::GetValue(
        'HKEY_CURRENT_USER\Control Panel\Desktop', 'WallPaper', '')
}

function Set-DesktopPicture([string]$Path) {
    if ($Path -eq (Get-DesktopPicture)) { return }
    if ($Path -notmatch '^[A-Za-z]:\\' -or $Path.Length -ge 260 -or
        -not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw 'Expected a local picture path shorter than 260 characters.'
    }
    if (-not ('ClockWallpaper.Native' -as [type])) {
        Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
namespace ClockWallpaper {
    public static class Native {
        [DllImport("user32.dll", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
        public static extern bool SystemParametersInfoW(uint action, uint parameter, string path, uint flags);
    }
}
'@
    }
    # SPI_SETDESKWALLPAPER, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE
    if (-not [ClockWallpaper.Native]::SystemParametersInfoW(20, 0, $Path, 3)) {
        $code = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
        throw "Cannot set the desktop picture. Win32 error $code."
    }
}

function Get-ClockState {
    $state = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($state.Script -ne $PSCommandPath -or $state.Task -ne $taskName) {
        throw 'This account has a different wallpaper pack. Run -Remove from the original folder.'
    }
    return $state
}

function Invoke-ClockAction {
    if ($Once) {
        Set-DesktopPicture (Get-ClockPicture)
        return
    }
    if ($Tick) {
        # A queued start after removal must not change the desktop.
        if (Test-Path -LiteralPath $statePath) {
            $null = Get-ClockState
            Set-DesktopPicture (Get-ClockPicture)
        }
        return
    }
    $task = $null
    try {
        $task = Get-ScheduledTask -TaskPath '\' -TaskName $taskName -ErrorAction Stop
    } catch {
        if ($_.CategoryInfo.Category -ne 'ObjectNotFound' -or
            $_.Exception -is [Management.Automation.CommandNotFoundException]) { throw }
    }
    if ($Remove) {
        $saved = Get-ClockState
        if ($task) {
            if (@($task.Actions).Count -ne 1 -or $task.Actions[0].Execute -ne $engine -or
                $task.Actions[0].Arguments -ne $arguments) {
                throw 'The scheduled task has changed. Inspect it in Task Scheduler before removal.'
            }
            Unregister-ScheduledTask -TaskPath '\' -TaskName $taskName -Confirm:$false
        }
        $current = Get-DesktopPicture
        if ($current -and [IO.Path]::GetDirectoryName($current) -eq $frames -and
            [IO.Path]::GetFileName($current) -match $pattern) {
            if ($saved.Previous -match '^[A-Za-z]:\\' -and
                (Test-Path -LiteralPath $saved.Previous -PathType Leaf)) {
                Set-DesktopPicture $saved.Previous
            } else {
                Write-Warning 'Previous local picture unavailable. Choose a picture in Windows Settings.'
            }
        } else {
            Write-Output 'Desktop no longer points to this pack. Leaving it unchanged.'
        }
        Remove-Item -LiteralPath $statePath
        Write-Output "Removed $taskName."
        return
    }

    if ($task -or (Test-Path -LiteralPath $statePath)) {
        throw 'An existing task or backup was found. Remove the installed pack first.'
    }
    if ($PSCommandPath -notmatch '^[A-Za-z]:\\' -or $PSCommandPath.Contains('%')) {
        throw 'Install from a local path without percent signs.'
    }
    $picture = Get-ClockPicture
    $owner = New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
    $action = New-ScheduledTaskAction -Execute $engine -Argument $arguments
    $login = New-ScheduledTaskTrigger -AtLogOn -User $identity.Name
    $now = Get-Date
    $start = $now.Date.AddHours($now.Hour).AddMinutes($now.Minute + 1)
    $clock = New-ScheduledTaskTrigger -Once -At $start -RepetitionInterval (New-TimeSpan -Minutes 1)
    $options = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries `
        -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 1)
    $saved = @{ Script = $PSCommandPath; Task = $taskName; Previous = (Get-DesktopPicture) }
    $saved | ConvertTo-Json | Out-File -LiteralPath $statePath -Encoding UTF8 -NoClobber
    try {
        Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Principal $owner `
            -Action $action -Trigger @($login, $clock) -Settings $options `
            -Description '24-hour wallpaper. Select a local picture using the local clock.' | Out-Null
    } catch {
        Remove-Item -LiteralPath $statePath
        throw
    }
    try {
        Set-DesktopPicture $picture
    } catch {
        Unregister-ScheduledTask -TaskPath '\' -TaskName $taskName -Confirm:$false
        Remove-Item -LiteralPath $statePath
        throw
    }
    Write-Output "Installed $taskName. Run .\Windows-Clock.ps1 -Remove before moving this pack."
}

# Serialize a manual change or removal with a scheduled update in this session.
$lock = [Threading.Mutex]::new($false, "Local\$taskName")
$held = $false
try {
    try { $held = $lock.WaitOne(30000) }
    catch [Threading.AbandonedMutexException] { $held = $true }
    if (-not $held) { throw 'Another wallpaper operation is still running.' }
    Invoke-ClockAction
} finally {
    if ($held) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
