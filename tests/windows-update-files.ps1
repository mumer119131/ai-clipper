# PowerShell 5.1+ with Node 24+. No network or real installation required.
$ErrorActionPreference = 'Stop'
$previousDatabase = $env:DATABASE_URL
$repoRoot = Split-Path -Parent $PSScriptRoot
$baseDir = Join-Path ([IO.Path]::GetTempPath()) ('clipper-update-' + [guid]::NewGuid().ToString('N'))
$nodePath = (Get-Command node -CommandType Application | Select-Object -First 1).Source
function Put-File($path, $text) {
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path))
    [IO.File]::WriteAllText($path, $text)
}
function Check-File($path, $expected) {
    if ([IO.File]::ReadAllText($path) -ne $expected) { throw "Wrong contents: $path" }
}
function Invoke-RestMethod { return @{sha = 'd' * 40} }
function Invoke-WebRequest { }
function Expand-Archive {
    param($LiteralPath, $DestinationPath)
    $folder = Join-Path $DestinationPath 'archive'
    foreach ($name in @('src/main.ts', 'public/test.jpg', 'remotion/index.ts', 'prisma/schema.prisma',
        'prisma/migrations/v2/migration.sql', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'next.config.ts',
        'tsconfig.json', 'postcss.config.mjs', 'eslint.config.mjs', 'components.json', 'README.md', '.env.example',
        'Start AI Clipper.cmd', 'scripts/windows-launcher.ps1', 'scripts/windows-update.ps1', 'scripts/windows-update-db.mjs',
        'scripts/windows-update-files.mjs', 'scripts/windows-dependencies.ps1', 'scripts/models/test/model.txt')) {
        Put-File (Join-Path $folder $name) 'new'
    }
    if ($scenario -eq 'missing-path') {
        # Exercise a late file swap failure after the app directories were moved.
        Put-File (Join-Path $folder 'scripts/blocked/test.txt') 'new'
    }
    Put-File (Join-Path $folder 'scripts/windows-setup.ps1') @'
param([switch]$PrepareUpdate)
if (!$PrepareUpdate) { exit 2 }
[void][IO.Directory]::CreateDirectory('.next')
[IO.File]::WriteAllText('.next/BUILD_ID', 'new')
[void][IO.Directory]::CreateDirectory('node_modules/prisma/build')
[IO.File]::WriteAllText('node_modules/prisma/build/index.js', "const db = new (require('node:sqlite').DatabaseSync)('prisma/dev.db'); db.exec('UPDATE info SET x=2'); db.close(); if(require('fs').existsSync('fail-migration'))process.exit(5)")
'@
}
try {
    $env:DATABASE_URL = 'file:./dev.db'
    foreach ($scenario in @('success', 'migration-failure', 'missing-path')) {
        $fail = $scenario -ne 'success'
        $install = Join-Path $baseDir ("OneDrive " + [char]0x30C9 + "/test $scenario")
        $testScript = Join-Path $install 'scripts/windows-update.ps1'
        $text = [IO.File]::ReadAllText((Join-Path $repoRoot 'scripts/windows-update.ps1'))
        # Use this PowerShell on non-Windows and avoid copying the Node runtime.
        $text = $text.Replace("Join-Path `$tools 'node/node.exe'", '$nodePath').Replace("Join-Path `$PSHOME 'powershell.exe'", '(Get-Process -Id $PID).Path')
        Put-File $testScript $text
        foreach ($name in @('windows-dependencies.ps1', 'windows-update-files.mjs', 'windows-update-db.mjs')) {
            Copy-Item -LiteralPath (Join-Path $repoRoot "scripts/$name") -Destination (Join-Path $install 'scripts')
        }
        foreach ($name in @('src/main.ts', 'prisma/schema.prisma', 'prisma/migrations/v1/migration.sql', 'scripts/windows-launcher.ps1',
            'scripts/models/test/model.txt', '.next/BUILD_ID', 'node_modules/old.txt', 'storage/export.mp4', 'Start AI Clipper.cmd')) {
            Put-File (Join-Path $install $name) 'old'
        }
        Put-File (Join-Path $install '.env') 'DATABASE_URL=file:./dev.db'
        if ($scenario -eq 'migration-failure') { Put-File (Join-Path $install 'fail-migration') 'fail' }
        if ($scenario -eq 'missing-path') { Put-File (Join-Path $install 'scripts/blocked') 'original' }
        Set-Location -LiteralPath $install
        & $nodePath -e "new (require('node:sqlite').DatabaseSync)('prisma/dev.db').exec('CREATE TABLE info(x); INSERT INTO info VALUES(1)')"
        if ($LASTEXITCODE -ne 0) { throw 'Could not create test database.' }
        & $testScript
        if (($LASTEXITCODE -ne 0) -ne $fail) { throw "Unexpected updater status: $LASTEXITCODE" }
        if (Test-Path -LiteralPath 'bin/update-pending') { throw 'Recovery did not finish.' }
        $expected = if ($fail) { 'old' } else { 'new' }
        foreach ($name in @('src/main.ts', 'scripts/windows-launcher.ps1', 'scripts/models/test/model.txt', 'Start AI Clipper.cmd', '.next/BUILD_ID')) {
            Check-File (Join-Path $install $name) $expected
        }
        Check-File (Join-Path $install 'storage/export.mp4') 'old'
        Check-File (Join-Path $install '.env') 'DATABASE_URL=file:./dev.db'
        if ($scenario -eq 'missing-path') { Check-File (Join-Path $install 'scripts/blocked') 'original' }
        if ($fail) {
            Check-File (Join-Path $install 'node_modules/old.txt') 'old'
            if (Test-Path -LiteralPath 'public') { throw 'New files not removed.' }
        }
        $result = & $nodePath -e "console.log(new (require('node:sqlite').DatabaseSync)('prisma/dev.db').prepare('SELECT x FROM info').get().x)"
        if ($result -ne $(if ($fail) { 1 } else { 2 })) { throw 'Wrong database contents.' }
        Write-Host "PASS: $scenario"
    }
} finally {
    $env:DATABASE_URL = $previousDatabase
    Set-Location -LiteralPath $repoRoot
    if (Test-Path -LiteralPath $baseDir) { Remove-Item -LiteralPath $baseDir -Recurse -Force }
}
