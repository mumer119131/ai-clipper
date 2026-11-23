#requires -Version 5.1
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$tools = Join-Path $root 'bin'
$logs = Join-Path $tools 'logs'
$setupStage = Join-Path $logs 'setup-stage.txt'
$setupCompletion = Join-Path $logs 'setup-complete.txt'
$storage = Join-Path $root 'storage'
$nodeDir = Join-Path $tools 'node'
$powerShell = Join-Path $PSHOME 'powershell.exe'
$setup = Join-Path $PSScriptRoot 'windows-setup.ps1'
$updater = Join-Path $PSScriptRoot 'windows-update.ps1'
$pendingUpdate = Join-Path $tools 'update-pending'
$recoverUpdate = Join-Path $pendingUpdate 'windows-update.ps1'
$githubTokenFile = Join-Path $tools 'github-update-token.txt'
$appUrl = 'http://localhost:3000'
$env:Path = "$nodeDir;$tools;$env:Path"
$env:INTERNAL_URL = 'http://127.0.0.1:3000'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:DENO_NO_UPDATE_CHECK = '1'

$form = New-Object System.Windows.Forms.Form
$form.Text = 'AI Clipper'
$form.StartPosition = 'CenterScreen'
$form.ClientSize = New-Object System.Drawing.Size(525, 373)
$form.MinimumSize = New-Object System.Drawing.Size(545, 418)
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$form.AutoScaleMode = 'Dpi'

$layout = New-Object System.Windows.Forms.TableLayoutPanel
$layout.Dock = 'Fill'
$layout.Padding = New-Object System.Windows.Forms.Padding(18)
$layout.ColumnCount = 1
$layout.RowCount = 6
$form.Controls.Add($layout)
foreach ($height in @(43, 55, 48, 48, 48)) {
    [void]$layout.RowStyles.Add((New-Object System.Windows.Forms.RowStyle('Absolute', $height)))
}
[void]$layout.RowStyles.Add((New-Object System.Windows.Forms.RowStyle('Percent', 100)))

$title = New-Object System.Windows.Forms.Label
$title.Text = 'AI Clipper'
$title.Font = New-Object System.Drawing.Font('Segoe UI', 22, [System.Drawing.FontStyle]::Bold)
$title.Dock = 'Fill'
$layout.Controls.Add($title, 0, 0)

$statusLabel = New-Object System.Windows.Forms.Label
$statusLabel.Text = 'Stopped. Start the server to open AI Clipper in your browser.'
$statusLabel.Dock = 'Fill'
$statusLabel.TextAlign = 'MiddleLeft'
$layout.Controls.Add($statusLabel, 0, 1)

function New-ButtonRow([int]$Index) {
    $panel = New-Object System.Windows.Forms.FlowLayoutPanel
    $panel.Dock = 'Fill'
    $panel.WrapContents = $false
    $layout.Controls.Add($panel, 0, $Index)
    return $panel
}

function New-LauncherButton($Panel, [string]$Label, [int]$Width) {
    $button = New-Object System.Windows.Forms.Button
    $button.Text = $Label
    $button.Width = $Width
    $button.Height = 34
    $Panel.Controls.Add($button)
    return $button
}

$serverRow = New-ButtonRow 2
$startButton = New-LauncherButton $serverRow 'Start server' 141
$stopButton = New-LauncherButton $serverRow 'Stop server' 141
$browserButton = New-LauncherButton $serverRow 'Open app' 141
$toolsRow = New-ButtonRow 3
$updateButton = New-LauncherButton $toolsRow 'Update downloader' 141
$exportsButton = New-LauncherButton $toolsRow 'Open files' 141
$logsButton = New-LauncherButton $toolsRow 'Open logs' 141
$appUpdateRow = New-ButtonRow 4
$appUpdateButton = New-LauncherButton $appUpdateRow 'Update app' 141
$githubButton = New-LauncherButton $appUpdateRow 'GitHub access' 141
$form.AcceptButton = $startButton

$details = New-Object System.Windows.Forms.TextBox
$details.Multiline = $true
$details.ReadOnly = $true
$details.ScrollBars = 'Vertical'
$details.Dock = 'Fill'
$details.TabStop = $false
$details.Text = 'First launch downloads the tools and builds the app. Keep this window open while the server is running.'
$layout.Controls.Add($details, 0, 5)

$script:process = $null
$script:activity = 'idle'
$script:deadline = [DateTime]::MinValue
$script:setupStarted = [DateTime]::MinValue
$script:setupId = $null

function Set-LauncherStatus([string]$State, [string]$Message) {
    $script:activity = $State
    $statusLabel.Text = $Message
    $recovering = Test-Path -LiteralPath $pendingUpdate
    $startButton.Enabled = $State -eq 'idle' -and !$recovering
    $stopButton.Enabled = $State -notin @('idle', 'app-update')
    $stopButton.Text = if ($State -in @('preparing', 'updating')) { 'Cancel setup' } else { 'Stop server' }
    $browserButton.Enabled = $State -eq 'running'
    $updateButton.Enabled = $State -eq 'idle' -and !$recovering
    $appUpdateButton.Enabled = $State -eq 'idle'
    $githubButton.Enabled = $State -eq 'idle'
    $appUpdateButton.Text = if ($recovering) { 'Recover update' } else { 'Update app' }
}

function Show-LogTail([string]$Name) {
    $lines = foreach ($suffix in @('out', 'err')) {
        $file = Join-Path $logs "$Name.$suffix.log"
        $count = if ($suffix -eq 'out') { 8 } else { 2 }
        if (Test-Path -LiteralPath $file) { Get-Content -LiteralPath $file -Encoding UTF8 -Tail $count -ErrorAction SilentlyContinue }
    }
    $logText = (($lines -join [Environment]::NewLine) -replace ([char]27 + '\[[0-9;]*[A-Za-z]'), '').Trim()
    if ($logText -and $logText -ne $details.Text) {
        $details.Text = $logText
        $details.SelectionStart = $details.TextLength
        $details.ScrollToCaret()
    }
}

function Start-LoggedProcess([string]$File, [string]$Arguments, [string]$Name) {
    $params = @{
        FilePath = $File
        ArgumentList = $Arguments
        WorkingDirectory = $root
        RedirectStandardOutput = (Join-Path $logs "$Name.out.log")
        RedirectStandardError = (Join-Path $logs "$Name.err.log")
        PassThru = $true
        WindowStyle = 'Hidden'
    }
    $child = Start-Process @params
    # Windows PowerShell can lose access to the process handle after exit.
    try { $null = $child.Handle } catch { }
    return $child
}

function Test-LocalPort {
    $client = New-Object Net.Sockets.TcpClient
    try {
        $connect = $client.ConnectAsync([Net.IPAddress]::Loopback, 3000)
        return $connect.Wait(150) -and $client.Connected
    }
    catch { return $false }
    finally { $client.Dispose() }
}

function Start-Setup([switch]$Update) {
    if (!$Update -and (Test-LocalPort)) { throw 'Port 3000 is in use. Close the other local server, then try again.' }
    $script:setupId = [guid]::NewGuid().ToString('N')
    $arguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $setup + '"'
    $arguments += ' -CompletionId ' + $script:setupId
    if ($Update) { $arguments += ' -UpdateDownloader' }
    Remove-Item -LiteralPath $setupStage -ErrorAction SilentlyContinue
    $script:setupStarted = [DateTime]::UtcNow
    $script:process = Start-LoggedProcess $powerShell $arguments 'setup'
    $details.Clear()
    if ($Update) { Set-LauncherStatus 'updating' 'Updating the downloader...' }
    else { Set-LauncherStatus 'preparing' 'Preparing AI Clipper...' }
}

function Start-AppUpdate([switch]$Recover) {
    if (Test-LocalPort) { throw 'Stop the local AI Clipper server before updating.' }
    $script:setupId = [guid]::NewGuid().ToString('N')
    $file = if ($Recover) { $recoverUpdate } else { $updater }
    $arguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $file + '"'
    $arguments += ' -CompletionId ' + $script:setupId
    if ($Recover) { $arguments += ' -InstallRoot "' + $root + '"' }
    Remove-Item -LiteralPath $setupStage -ErrorAction SilentlyContinue
    $script:setupStarted = [DateTime]::UtcNow
    $script:process = Start-LoggedProcess $powerShell $arguments 'setup'
    $details.Clear()
    Set-LauncherStatus 'app-update' 'Preparing the app update...'
}

function Stop-LauncherProcess {
    if (!$script:process) { return }
    if (!$script:process.HasExited) {
        & "$env:SystemRoot\System32\taskkill.exe" /PID $script:process.Id /T /F 2>$null | Out-Null
        if (!$script:process.WaitForExit(3000)) { throw 'The server is still stopping. Try again in a moment.' }
    }
    $script:process.Dispose()
    $script:process = $null
    $message = if ($script:activity -in @('preparing', 'updating')) { 'Setup canceled. Click Start server to try again.' } else { 'Server stopped.' }
    Set-LauncherStatus 'idle' $message
}

function Confirm-Stop {
    $message = if ($script:activity -in @('preparing', 'updating')) {
        'Cancel setup? You can run it again from this window.'
    }
    else {
        'Stopping the server interrupts any active renders or uploads. Stop now?'
    }
    return [System.Windows.Forms.MessageBox]::Show(
        $form, $message,
        'Stop AI Clipper', 'YesNo', 'Question', 'Button2'
    ) -eq [System.Windows.Forms.DialogResult]::Yes
}

function Show-LauncherError([string]$Message) {
    [void][System.Windows.Forms.MessageBox]::Show($form, $Message, 'AI Clipper', 'OK', 'Error')
}

function Set-GitHubAccess {
    $dialog = New-Object System.Windows.Forms.Form
    $dialog.Text = 'GitHub access'
    $dialog.StartPosition = 'CenterParent'
    $dialog.ClientSize = New-Object System.Drawing.Size(455, 175)
    $dialog.FormBorderStyle = 'FixedDialog'
    $dialog.MaximizeBox = $false
    $dialog.MinimizeBox = $false
    $dialog.Font = $form.Font
    $dialog.AutoScaleMode = 'Dpi'
    $label = New-Object System.Windows.Forms.Label
    $label.Text = "Enter a GitHub token with Contents: Read access to mumer119131/ai-clipper. Save an empty field to remove the stored token."
    $label.SetBounds(16, 14, 423, 65)
    $inputBox = New-Object System.Windows.Forms.TextBox
    $inputBox.SetBounds(16, 83, 423, 28)
    $inputBox.UseSystemPasswordChar = $true
    $save = New-Object System.Windows.Forms.Button
    $save.Text = 'Save'
    $save.DialogResult = 'OK'
    $save.SetBounds(245, 126, 90, 32)
    $cancel = New-Object System.Windows.Forms.Button
    $cancel.Text = 'Cancel'
    $cancel.DialogResult = 'Cancel'
    $cancel.SetBounds(349, 126, 90, 32)
    $dialog.Controls.AddRange(@($label, $inputBox, $save, $cancel))
    $dialog.AcceptButton = $save
    $dialog.CancelButton = $cancel
    try {
        if ($dialog.ShowDialog($form) -ne [System.Windows.Forms.DialogResult]::OK) { return }
        $token = $inputBox.Text.Trim()
        if (!$token) {
            if (Test-Path -LiteralPath $githubTokenFile) { Remove-Item -LiteralPath $githubTokenFile }
            $details.Text = 'GitHub token removed.'
        }
        else {
            ConvertTo-SecureString $token -AsPlainText -Force | ConvertFrom-SecureString |
                Set-Content -LiteralPath $githubTokenFile -Encoding Ascii
            $details.Text = 'GitHub token saved for this Windows account.'
        }
    }
    finally { $dialog.Dispose() }
}

$githubButton.Add_Click({
    try { Set-GitHubAccess } catch { Show-LauncherError 'Could not save GitHub access.' }
})
$startButton.Add_Click({
    try { Start-Setup } catch { Show-LauncherError $_.Exception.Message }
})
$updateButton.Add_Click({
    try { Start-Setup -Update } catch { Show-LauncherError $_.Exception.Message }
})
$appUpdateButton.Add_Click({
    try { Start-AppUpdate -Recover:(Test-Path -LiteralPath $pendingUpdate) }
    catch { Show-LauncherError $_.Exception.Message }
})
$stopButton.Add_Click({
    if (Confirm-Stop) {
        try { Stop-LauncherProcess } catch { Show-LauncherError $_.Exception.Message }
    }
})
$browserButton.Add_Click({
    try { Start-Process $appUrl } catch { Show-LauncherError $_.Exception.Message }
})
$exportsButton.Add_Click({
    try {
        [void][IO.Directory]::CreateDirectory($storage)
        Invoke-Item -LiteralPath $storage
    }
    catch { Show-LauncherError $_.Exception.Message }
})
$logsButton.Add_Click({
    try { Invoke-Item -LiteralPath $logs } catch { Show-LauncherError $_.Exception.Message }
})

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 650
$timer.Add_Tick({
    if (!$script:process) { return }
    try {
        if ($script:activity -in @('preparing', 'updating', 'app-update')) {
            Show-LogTail 'setup'
            if (!$script:process.HasExited) {
                $stage = Get-Content -LiteralPath $setupStage -Raw -ErrorAction SilentlyContinue
                if ($stage) {
                    $elapsed = [DateTime]::UtcNow - $script:setupStarted
                    $statusLabel.Text = '{0}  ({1:mm\:ss})' -f $stage.Trim(), $elapsed
                }
                return
            }
            $script:process.Dispose()
            $script:process = $null
            # A fresh completion ID confirms success even if Start-Process
            # does not expose an exit code with redirected logs.
            $completion = Get-Content -LiteralPath $setupCompletion -Raw -ErrorAction SilentlyContinue
            if ($completion -ne $script:setupId) {
                Set-LauncherStatus 'idle' 'Setup ended early. Check setup.err.log in Open logs.'
                return
            }
            if ($script:activity -eq 'app-update') {
                $stage = Get-Content -LiteralPath $setupStage -Raw -ErrorAction SilentlyContinue
                Set-LauncherStatus 'idle' $stage
                return
            }
            if ($script:activity -eq 'updating') { Set-LauncherStatus 'idle' 'Downloader updated.'; return }
            if (Test-LocalPort) { throw 'Port 3000 was taken during setup. Close the other server, then try again.' }
            $script:process = Start-LoggedProcess (Join-Path $nodeDir 'node.exe') 'node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3000' 'server'
            $script:deadline = [DateTime]::UtcNow.AddSeconds(45)
            Set-LauncherStatus 'starting' 'Starting the server...'
            return
        }
        Show-LogTail 'server'
        if ($script:process.HasExited) {
            $script:process.Dispose()
            $script:process = $null
            Set-LauncherStatus 'idle' 'The server exited. Open logs for details.'
        }
        elseif ($script:activity -eq 'starting') {
            if ((Test-LocalPort) -and (Select-String -LiteralPath (Join-Path $logs 'server.out.log') -Pattern 'Ready in' -Quiet -ErrorAction SilentlyContinue)) {
                Set-LauncherStatus 'running' "Running at $appUrl"
                try { Start-Process $appUrl } catch { $details.Text = "Open $appUrl in your browser." }
            }
            elseif ([DateTime]::UtcNow -gt $script:deadline) {
                Stop-LauncherProcess
                Set-LauncherStatus 'idle' 'The server did not start in time. Check the logs.'
            }
        }
    }
    catch {
        if ($script:process) {
            $details.Text = $_.Exception.Message
        }
        else {
            Set-LauncherStatus 'idle' $_.Exception.Message
        }
    }
})

$form.Add_FormClosing({
    param($sender, $event)
    if ($script:process -and !$script:process.HasExited) {
        if ($script:activity -eq 'app-update') {
            $event.Cancel = $true
            Show-LauncherError 'Wait for the app update to finish before closing the launcher.'
            return
        }
        if (!(Confirm-Stop)) { $event.Cancel = $true; return }
        try { Stop-LauncherProcess } catch { $event.Cancel = $true; Show-LauncherError $_.Exception.Message }
    }
})

$mutex = New-Object System.Threading.Mutex($false, 'Local\AIClipperLauncher')
$locked = $false
try {
    try { $locked = $mutex.WaitOne(0) }
    catch [System.Threading.AbandonedMutexException] { $locked = $true }
    if (!$locked) {
        [void][System.Windows.Forms.MessageBox]::Show('The AI Clipper launcher is already open.', 'AI Clipper')
        return
    }
    if ([Environment]::Is64BitOperatingSystem -eq $false -or
        $env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') {
        throw 'This launcher supports 64-bit Windows on Intel or AMD.'
    }
    [void][IO.Directory]::CreateDirectory($logs)
    Set-LauncherStatus 'idle' $statusLabel.Text
    if (Test-Path -LiteralPath $pendingUpdate) {
        try { Start-AppUpdate -Recover } catch { Show-LauncherError $_.Exception.Message }
    }
    $timer.Start()
    [void]$form.ShowDialog()
}
catch { Show-LauncherError $_.Exception.Message }
finally {
    $timer.Dispose()
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
    $form.Dispose()
}
