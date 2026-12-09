#requires -Version 5.1
[CmdletBinding()]
param([guid]$CompletionId = [guid]::Empty, [string]$InstallRoot)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = if ($InstallRoot) { $InstallRoot } else { Split-Path -Parent $PSScriptRoot }
$tools = Join-Path $root 'bin'
$logs = Join-Path $tools 'logs'
$node = Join-Path $tools 'node/node.exe'
$pending = Join-Path $tools 'update-pending'
$stamp = Join-Path $tools 'updated-commit.txt'
$repo = 'mumer119131/ai-clipper'
$tokenFile = Join-Path $tools 'github-update-token.txt'

function Write-Stage([string]$Message) {
    [IO.File]::WriteAllText((Join-Path $logs 'setup-stage.txt'), $Message)
    Write-Host $Message
}

function Complete-Update([string]$Message) {
    Write-Stage $Message
    if ($CompletionId -ne [guid]::Empty) {
        [IO.File]::WriteAllText((Join-Path $logs 'setup-complete.txt'), $CompletionId.ToString('N'))
    }
}

function Invoke-Checked([string]$Executable, [string[]]$Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Update command failed (exit code $LASTEXITCODE). See the update log." }
}

function Test-CanReuseDependencies([string]$SourceRoot) {
    foreach ($name in @('package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'prisma/schema.prisma')) {
        if (!(Test-Path -LiteralPath $name -PathType Leaf) -or
            (Get-FileHash -LiteralPath $name).Hash -ne (Get-FileHash -LiteralPath (Join-Path $SourceRoot $name)).Hash) {
            return $false
        }
    }
    return (Test-AppDependencies $node)
}

function Get-AppRevision([string]$Token) {
    $headers = @{ Accept = 'application/vnd.github+json' }
    if ($Token) { $headers.Authorization = "Bearer $Token" }
    try {
        $revision = (Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/commits/main" -Headers $headers `
            -UserAgent 'AI-Clipper-Windows' -UseBasicParsing -TimeoutSec 45).sha
    }
    catch {
        $response = $_.Exception.Response
        $status = if ($response) { [int]$response.StatusCode }
        # GitHub returns 404 for private repositories. An authenticated retry
        # can also recover from GitHub's lower anonymous API rate limit.
        if (!$Token -and ($status -eq 404 -or ($status -in @(403, 429) -and (Test-Path -LiteralPath $tokenFile)))) {
            return $null
        }
        switch ($status) {
            401 { throw 'GitHub rejected the token (HTTP 401). Save a valid token in GitHub access.' }
            403 { throw 'GitHub denied the request or rate-limited it (HTTP 403). Check repository access or try again later.' }
            404 { throw 'GitHub could not find the private repository (HTTP 404). Check that the token has Contents: Read access to mumer119131/ai-clipper.' }
            429 { throw 'GitHub rate-limited the update check (HTTP 429). Try again later.' }
            default {
                if ($status) { throw "GitHub returned HTTP $status while checking for updates. Try again later." }
                throw 'Could not reach GitHub while checking for updates. Check this PC''s internet connection or proxy.'
            }
        }
    }
    if ($revision -notmatch '^[0-9a-f]{40}$') { throw 'GitHub did not return a valid revision.' }
    return $revision
}

function Read-GitHubToken {
    try {
        # Existing launchers save the encrypted value with a trailing CRLF.
        $encrypted = [IO.File]::ReadAllText($tokenFile).Trim()
        if (!$encrypted) { throw 'Missing encrypted token.' }
        $protected = ConvertTo-SecureString -String $encrypted
        try { return (New-Object PSCredential('github', $protected)).GetNetworkCredential().Password }
        finally { $protected.Dispose() }
    }
    catch { throw 'Could not read the saved token. Save it again in GitHub access under this Windows account.' }
}

function Save-AppArchive([string]$Revision, [string]$Destination, [string]$Token) {
    if (!$Token) {
        try { Invoke-WebRequest -Uri "https://codeload.github.com/$repo/zip/$Revision" -UseBasicParsing -TimeoutSec 600 -OutFile $Destination }
        catch { throw 'Could not download the public app archive from GitHub. Try again.' }
        return
    }
    Add-Type -AssemblyName System.Net.Http
    $handler = New-Object System.Net.Http.HttpClientHandler
    $handler.AllowAutoRedirect = $false
    $client = New-Object System.Net.Http.HttpClient($handler)
    try {
        $client.Timeout = [TimeSpan]::FromSeconds(45)
        $client.DefaultRequestHeaders.UserAgent.ParseAdd('AI-Clipper-Windows')
        $client.DefaultRequestHeaders.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $Token)
        $response = $client.GetAsync("https://api.github.com/repos/$repo/zipball/$Revision").GetAwaiter().GetResult()
        try {
            $download = $response.Headers.Location
            if ([int]$response.StatusCode -ne 302 -or !$download -or $download.Scheme -ne 'https' -or
                $download.Host -ne 'codeload.github.com' -or $download.UserInfo) {
                throw ('GitHub did not grant the app download (HTTP {0}). Verify repository access and try again.' -f [int]$response.StatusCode)
            }
        }
        finally { $response.Dispose() }
        try { Invoke-WebRequest -Uri $download -UseBasicParsing -TimeoutSec 600 -OutFile $Destination }
        catch { throw 'Could not download the app archive from GitHub. Try again.' }
    }
    finally { $client.Dispose() }
}

function Remove-AppEntry([string]$Path) {
    # Node removes junctions themselves instead of recursing into their targets.
    Invoke-Checked $node @('-e', "require('node:fs').rmSync(process.argv[1], {recursive:true, force:true, maxRetries:3})", $Path)
}

function Restore-Update {
    $saved = Get-Content -LiteralPath (Join-Path $pending 'journal.json') -Raw | ConvertFrom-Json
    Write-Stage 'Restoring the previous app...'
    if (Test-Path -LiteralPath (Join-Path $saved.backup 'migration-started')) {
        Invoke-Checked $node @((Join-Path $pending 'windows-update-db.mjs'), 'restore', $root, $saved.backup)
    }
    foreach ($entry in $saved.entries) {
        $live = Join-Path $root $entry.name
        $old = Join-Path $saved.backup $entry.name
        if ($entry.copy) {
            if (Test-Path -LiteralPath $old) { Copy-Item -LiteralPath $old -Destination $live -Force }
            elseif (!$entry.existed -and (Test-Path -LiteralPath $live)) { Remove-Item -LiteralPath $live -Force }
        }
        elseif (Test-Path -LiteralPath $old) {
            if (Test-Path -LiteralPath $live) { Remove-AppEntry $live }
            Move-Item -LiteralPath $old -Destination $live
        }
        elseif (!$entry.existed -and (Test-Path -LiteralPath $live)) {
            Remove-AppEntry $live
        }
    }
    Remove-Item -LiteralPath $pending -Recurse -Force
}

[void][IO.Directory]::CreateDirectory($logs)
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Set-Location -LiteralPath $root
$env:Path = "$tools;$(Split-Path -Parent $node);$env:Path"
$scratch = Join-Path $tools ('update-download-' + [Guid]::NewGuid().ToString('N'))

try {
    if ($InstallRoot) {
        Restore-Update
        Complete-Update 'Previous app restored. You can start it or retry the update.'
        exit 0
    }
    if (Test-Path -LiteralPath $pending) { throw 'An interrupted update needs recovery. Reopen the launcher.' }
    if (Test-Path -LiteralPath '.git') { throw 'This updater is for ZIP installs. Update this Git checkout with Git.' }

    if (!(Test-Path -LiteralPath $node)) { throw 'Run Start server once to install the Windows tools before updating.' }

    Write-Stage 'Checking GitHub for updates...'
    $token = $null
    $commit = Get-AppRevision
    if ($null -eq $commit) {
        if (!(Test-Path -LiteralPath $tokenFile)) {
            throw 'GitHub did not find the repository anonymously. For a private repository, save a Contents: Read token in GitHub access.'
        }
        $token = Read-GitHubToken
        $commit = Get-AppRevision $token
    }
    if ((Test-Path -LiteralPath $stamp) -and (Get-Content -LiteralPath $stamp -Raw).Trim() -eq $commit -and
        (Test-Path -LiteralPath '.next/BUILD_ID')) {
        Complete-Update 'AI Clipper is already up to date.'
        exit 0
    }

    Write-Stage 'Downloading the app update...'
    [void][IO.Directory]::CreateDirectory($scratch)
    $archive = Join-Path $scratch 'app.zip'
    $unpacked = Join-Path $scratch 'source'
    Save-AppArchive $commit $archive $token
    $token = $null
    Expand-Archive -LiteralPath $archive -DestinationPath $unpacked
    $directories = @(Get-ChildItem -LiteralPath $unpacked -Directory)
    if ($directories.Count -ne 1) { throw 'The GitHub archive has an unexpected layout.' }
    $source = $directories[0].FullName

    # Keep the installation path stable: pnpm can create absolute Windows junctions.
    # Only replace app files. The database can live alongside the Prisma schema.
    $paths = @('src', 'public', 'remotion', 'prisma/schema.prisma', 'prisma/migrations',
        'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'next.config.ts',
        'tsconfig.json', 'postcss.config.mjs', 'eslint.config.mjs', 'components.json',
        'README.md', '.env.example', 'Start AI Clipper.cmd')
    $scriptFiles = @(Get-ChildItem -LiteralPath (Join-Path $source 'scripts') -File -Recurse | ForEach-Object {
        $_.FullName.Substring($source.Length + 1)
    })
    foreach ($name in ($paths + @('scripts/windows-launcher.ps1', 'scripts/windows-setup.ps1', 'scripts/windows-update.ps1', 'scripts/windows-update-db.mjs', 'scripts/windows-dependencies.ps1'))) {
        if (!(Test-Path -LiteralPath (Join-Path $source $name))) { throw "The update archive is missing $name." }
    }
    . (Join-Path $PSScriptRoot 'windows-dependencies.ps1')
    $reuseDependencies = Test-CanReuseDependencies $source
    $buildEntries = @('.next', 'bin/build-fingerprint.txt', 'bin/updated-commit.txt')
    if (!$reuseDependencies) { $buildEntries += 'node_modules' }
    $backup = Join-Path $tools ('update-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
    [void][IO.Directory]::CreateDirectory($backup)
    $entries = foreach ($name in ($paths + $scriptFiles + $buildEntries)) {
        @{ name = $name; existed = (Test-Path -LiteralPath (Join-Path $root $name)); copy = ($name -match '^scripts[\/]') }
    }

    # Publish recovery information before touching the installation.
    $recovery = Join-Path $scratch 'recovery'
    [void][IO.Directory]::CreateDirectory($recovery)
    Copy-Item -LiteralPath $PSCommandPath -Destination (Join-Path $recovery 'windows-update.ps1')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'windows-update-db.mjs') -Destination $recovery
    @{ backup = $backup; entries = @($entries) } | ConvertTo-Json -Depth 4 |
        Set-Content -LiteralPath (Join-Path $recovery 'journal.json') -Encoding UTF8
    Write-Stage 'Backing up the local database...'
    Invoke-Checked $node @((Join-Path $recovery 'windows-update-db.mjs'), 'backup', $root, $backup)
    Move-Item -LiteralPath $recovery -Destination $pending

    foreach ($entry in $entries) {
        $live = Join-Path $root $entry.name
        $old = Join-Path $backup $entry.name
        $new = Join-Path $source $entry.name
        if ($entry.existed) {
            [void][IO.Directory]::CreateDirectory((Split-Path -Parent $old))
            if ($entry.copy) { Copy-Item -LiteralPath $live -Destination $old }
            else { Move-Item -LiteralPath $live -Destination $old }
        }
        if (Test-Path -LiteralPath $new) {
            [void][IO.Directory]::CreateDirectory((Split-Path -Parent $live))
            if ($entry.copy) { Copy-Item -LiteralPath $new -Destination $live -Force }
            else { Move-Item -LiteralPath $new -Destination $live }
        }
    }

    $powershell = Join-Path $PSHOME 'powershell.exe'
    $setupArguments = @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
        '-File', (Join-Path $root 'scripts/windows-setup.ps1'), '-PrepareUpdate')
    if ($reuseDependencies) {
        Write-Stage 'Reusing installed app dependencies...'
        $setupArguments += '-ReuseDependencies'
        $previousCache = Join-Path $backup '.next/cache/webpack'
        if (Test-Path -LiteralPath $previousCache -PathType Container) {
            # The compiler cache can be regenerated and is not needed for rollback.
            $cacheDir = Join-Path $root '.next/cache'
            try {
                [void][IO.Directory]::CreateDirectory($cacheDir)
                Move-Item -LiteralPath $previousCache -Destination $cacheDir
            }
            catch { Write-Host 'Could not reuse the previous build cache. Continuing with the build.' }
        }
    }
    Invoke-Checked $powershell $setupArguments

    Write-Stage 'Applying database migrations...'
    [IO.File]::WriteAllText((Join-Path $backup 'migration-started'), '')
    Invoke-Checked $node @('node_modules/prisma/build/index.js', 'migrate', 'deploy')
    [IO.File]::WriteAllText($stamp, $commit)
    # Rename the recovery journal as the commit point.
    Move-Item -LiteralPath $pending -Destination (Join-Path $scratch 'finished')
    foreach ($name in @('node_modules', '.next')) {
        $oldBuild = Join-Path $backup $name
        if (Test-Path -LiteralPath $oldBuild) {
            try { Remove-AppEntry $oldBuild } catch { Write-Host "Previous build files are retained in $backup." }
        }
    }
    Complete-Update ('App updated to ' + $commit.Substring(0, 8) + '. Close and reopen the launcher.')
}
catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    if (!$InstallRoot -and (Test-Path -LiteralPath $pending)) {
        try { Restore-Update }
        catch { [Console]::Error.WriteLine('Recovery could not finish. Close other apps using this folder and reopen the launcher. ' + $_.Exception.Message) }
    }
    exit 1
}
finally {
    if (Test-Path -LiteralPath $scratch) { Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue }
}
