#requires -Version 5.1
[CmdletBinding()]
param([switch]$UpdateDownloader, [switch]$PrepareUpdate, [guid]$CompletionId = [guid]::Empty)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$tools = Join-Path $root 'bin'
$nodeDir = Join-Path $tools 'node'
$node = Join-Path $nodeDir 'node.exe'
$downloader = Join-Path $tools 'yt-dlp.exe'
$stageFile = Join-Path $tools 'logs/setup-stage.txt'

function Write-SetupStage([string]$Message) {
    [IO.File]::WriteAllText($stageFile, $Message)
    Write-Host $Message
}

function Complete-Setup([string]$Message) {
    if ($CompletionId -ne [guid]::Empty) {
        $completionFile = Join-Path $tools 'logs/setup-complete.txt'
        [IO.File]::WriteAllText($completionFile, $CompletionId.ToString('N'))
    }
    Write-Host $Message
}

function Get-ReleaseText([string]$Uri) {
    $response = Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec 45
    if ($response.Content -is [byte[]]) { return [Text.Encoding]::UTF8.GetString($response.Content) }
    return [string]$response.Content
}

function Find-ReleaseHash([string]$Manifest, [string]$Name) {
    $pattern = '(?im)^([a-f0-9]{64})\s+\*?' + [regex]::Escape($Name) + '\s*$'
    $entry = [regex]::Match($Manifest, $pattern)
    if (!$entry.Success) { throw "No checksum was published for $Name." }
    return $entry.Groups[1].Value
}

function Save-VerifiedDownload([string]$Uri, [string]$Target, [string]$Hash) {
    if ($Hash -notmatch '^[a-f0-9]{64}$') { throw "The download checksum is invalid." }
    Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec 600 -OutFile $Target
    if ((Get-FileHash -LiteralPath $Target -Algorithm SHA256).Hash -ne $Hash) {
        throw "Checksum mismatch for $(Split-Path -Leaf $Target). Try again."
    }
}

function Invoke-Node([string[]]$Arguments) {
    & $node @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Node command failed (exit code $LASTEXITCODE)." }
}

function Test-AppDependencies {
    # Checking the CLI file alone misses broken links or files inside pnpm packages.
    # Keep this check separate from migrations so database errors don't trigger a reinstall.
    $probe = @'
try {
    const { createRequire } = require('node:module');
    const fromPrisma = createRequire(require.resolve('prisma/package.json'));
    fromPrisma('@prisma/engines');
    require('next/package.json');
} catch (error) {
    console.log(error.message);
    process.exitCode = 1;
}
'@
    & $node '-e' $probe | Out-Host
    return $LASTEXITCODE -eq 0
}

function Get-BuildFingerprint {
    $files = @(Get-Item -LiteralPath @(
        'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs'
    ))
    $files += @(Get-ChildItem -LiteralPath @('src', 'remotion', 'prisma/migrations', 'public') -File -Recurse)
    $files += Get-Item -LiteralPath 'prisma/schema.prisma'
    $hashes = foreach ($file in $files | Sort-Object FullName) {
        $file.FullName.Substring($root.Length) + ':' + (Get-FileHash -LiteralPath $file.FullName).Hash
    }
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [Convert]::ToBase64String($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes(($hashes -join "`n")))) }
    finally { $sha.Dispose() }
}

function Initialize-Environment {
    if (Test-Path -LiteralPath '.env') { return }
    $bytes = New-Object byte[] 32
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($bytes) }
    finally { $random.Dispose() }
    $secret = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
    @('DATABASE_URL="file:./dev.db"', ('APP_SECRET="' + $secret + '"')) | Set-Content -LiteralPath '.env' -Encoding Ascii
}

Set-Location -LiteralPath $root
$env:PATH = @($nodeDir, $tools, $env:PATH) -join [IO.Path]::PathSeparator
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:DENO_NO_UPDATE_CHECK = '1'
$env:PRISMA_HIDE_UPDATE_MESSAGE = '1'
$env:NO_COLOR = '1'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$scratch = Join-Path ([IO.Path]::GetTempPath()) ('ai-clipper-' + [Guid]::NewGuid().ToString('N'))

try {
    [void][IO.Directory]::CreateDirectory($tools)
    [void][IO.Directory]::CreateDirectory((Split-Path -Parent $stageFile))
    [void][IO.Directory]::CreateDirectory($scratch)

    if ($UpdateDownloader -or !(Test-Path -LiteralPath $downloader)) {
        Write-SetupStage 'Downloading yt-dlp...'
        $release = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download'
        $asset = Join-Path $scratch 'yt-dlp.exe'
        Save-VerifiedDownload "$release/yt-dlp.exe" $asset (Find-ReleaseHash (Get-ReleaseText "$release/SHA2-256SUMS") 'yt-dlp.exe')
        Copy-Item -LiteralPath $asset -Destination $downloader -Force
        if ($UpdateDownloader) {
            Complete-Setup 'Downloader updated.'
            exit 0
        }
    }

    $npm = Join-Path $nodeDir 'node_modules\npm\bin\npm-cli.js'
    if (!(Test-Path -LiteralPath $node) -or !(Test-Path -LiteralPath $npm)) {
        Write-SetupStage 'Installing Node.js...'
        $release = 'https://nodejs.org/download/release/latest-v24.x'
        $manifest = Get-ReleaseText "$release/SHASUMS256.txt"
        $asset = [regex]::Match($manifest, 'node-v24\.\d+\.\d+-win-x64\.zip').Value
        if (!$asset) { throw 'The Node.js download list is missing the Windows x64 build.' }
        $archive = Join-Path $scratch $asset
        $unpacked = Join-Path $scratch 'node'
        Save-VerifiedDownload "$release/$asset" $archive (Find-ReleaseHash $manifest $asset)
        Expand-Archive -LiteralPath $archive -DestinationPath $unpacked
        $source = Join-Path $unpacked ([IO.Path]::GetFileNameWithoutExtension($asset))
        [void][IO.Directory]::CreateDirectory($nodeDir)
        Get-ChildItem -LiteralPath $source | Copy-Item -Destination $nodeDir -Recurse -Force
    }

    $ffmpeg = Join-Path $tools 'ffmpeg.exe'
    $ffprobe = Join-Path $tools 'ffprobe.exe'
    if (!(Test-Path -LiteralPath $ffmpeg) -or !(Test-Path -LiteralPath $ffprobe)) {
        Write-SetupStage 'Installing FFmpeg and FFprobe...'
        $release = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest'
        $name = 'ffmpeg-master-latest-win64-gpl.zip'
        $archive = Join-Path $scratch $name
        $unpacked = Join-Path $scratch 'ffmpeg'
        Save-VerifiedDownload "$release/$name" $archive (Find-ReleaseHash (Get-ReleaseText "$release/checksums.sha256") $name)
        Expand-Archive -LiteralPath $archive -DestinationPath $unpacked
        foreach ($target in @($ffmpeg, $ffprobe)) {
            $file = Get-ChildItem -LiteralPath $unpacked -Filter (Split-Path -Leaf $target) -File -Recurse | Select-Object -First 1
            if (!$file) { throw "The FFmpeg archive is missing $(Split-Path -Leaf $target)." }
            Copy-Item -LiteralPath $file.FullName -Destination $target -Force
        }
    }

    $deno = Join-Path $tools 'deno.exe'
    if (!(Test-Path -LiteralPath $deno)) {
        Write-SetupStage 'Installing the YouTube downloader runtime...'
        $release = 'https://github.com/denoland/deno/releases/latest/download'
        $name = 'deno-x86_64-pc-windows-msvc.zip'
        $archive = Join-Path $scratch $name
        $unpacked = Join-Path $scratch 'deno'
        $checksum = Get-ReleaseText "$release/$name.sha256sum"
        $hash = [regex]::Match($checksum, '(?im)^\s*(?:Hash\s*:\s*)?([a-f0-9]{64})\b').Groups[1].Value
        Save-VerifiedDownload "$release/$name" $archive $hash
        Expand-Archive -LiteralPath $archive -DestinationPath $unpacked
        Copy-Item -LiteralPath (Join-Path $unpacked 'deno.exe') -Destination $deno -Force
    }

    Initialize-Environment
    $stamp = Join-Path $tools 'build-fingerprint.txt'
    $fingerprint = Get-BuildFingerprint
    $next = 'node_modules/next/dist/bin/next'
    $prisma = 'node_modules/prisma/build/index.js'
    $repairDependencies = (Test-Path -LiteralPath 'node_modules') -and
        (!(Test-Path -LiteralPath $next) -or !(Test-Path -LiteralPath $prisma) -or !(Test-AppDependencies))
    $needsBuild = $repairDependencies -or !(Test-Path -LiteralPath $stamp) -or
        ([string](Get-Content -LiteralPath $stamp -Raw)).Trim() -ne $fingerprint -or
        !(Test-Path -LiteralPath $next) -or !(Test-Path -LiteralPath $prisma) -or
        !(Test-Path -LiteralPath '.next/BUILD_ID')
    if ($needsBuild) {
        if (Test-Path -LiteralPath $stamp) { Remove-Item -LiteralPath $stamp }
        $install = @($npm, 'exec', '--yes', '--package=pnpm@11.10.0', '--', 'pnpm', 'install', '--frozen-lockfile')
        if ($repairDependencies) {
            Write-SetupStage 'Repairing missing or damaged app dependencies...'
            # Node removes junctions themselves, leaving their targets intact.
            Invoke-Node @('-e', "require('node:fs').rmSync('node_modules', {recursive:true, force:true, maxRetries:3})")
            Invoke-Node ($install + '--force')
        }
        else {
            Write-SetupStage 'Installing app dependencies...'
            Invoke-Node ($install + '--prefer-offline')
        }
        Write-SetupStage 'Generating the database client...'
        Invoke-Node @($prisma, 'generate')
    }

    if ($PrepareUpdate) {
        # Build against a disposable database before migrating the user's data.
        $buildDatabase = Join-Path $scratch 'build.db'
        [IO.File]::WriteAllBytes($buildDatabase, [byte[]]@())
        $env:DATABASE_URL = 'file:' + $buildDatabase.Replace([char]92, [char]47)
    }
    Write-SetupStage 'Checking the database...'
    Invoke-Node @($prisma, 'migrate', 'deploy')
    if ($needsBuild) {
        Write-SetupStage 'Building AI Clipper...'
        $env:AI_CLIPPER_WINDOWS_PACKAGE_BUILD = '1'
        try { Invoke-Node @($next, 'build', '--webpack') }
        finally { Remove-Item Env:AI_CLIPPER_WINDOWS_PACKAGE_BUILD -ErrorAction SilentlyContinue }
        Set-Content -LiteralPath $stamp -Value $fingerprint -Encoding Ascii
    }
    Complete-Setup 'Ready to start AI Clipper.'
    exit 0
}
catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
finally {
    if (Test-Path -LiteralPath $scratch) { Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue }
}
