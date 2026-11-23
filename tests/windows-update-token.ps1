# Run with PowerShell. Uses a fake token and mocks GitHub.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('clipper-token-test-' + [guid]::NewGuid().ToString('N'))
try {
    $expected = 'github_pat_test_fixture'
    $commit = 'a' * 40
    $completion = [guid]::NewGuid()
    foreach ($dir in @('scripts', 'bin/node', 'bin/logs', '.next')) {
        [void][IO.Directory]::CreateDirectory((Join-Path $fixture $dir))
    }
    $updater = Join-Path $fixture 'scripts/windows-update.ps1'
    Copy-Item -LiteralPath (Join-Path $root 'scripts/windows-update.ps1') -Destination $updater
    [IO.File]::WriteAllText((Join-Path $fixture 'bin/node/node.exe'), '')
    [IO.File]::WriteAllText((Join-Path $fixture '.next/BUILD_ID'), 'fixture')
    [IO.File]::WriteAllText((Join-Path $fixture 'bin/updated-commit.txt'), $commit)
    $encrypted = ConvertTo-SecureString $expected -AsPlainText -Force | ConvertFrom-SecureString
    [IO.File]::WriteAllText((Join-Path $fixture 'bin/github-update-token.txt'), $encrypted + [char]13 + [char]10)
    function Invoke-RestMethod {
        param($Uri, $Headers, $UserAgent, [switch]$UseBasicParsing, $TimeoutSec)
        if ($Uri -ne 'https://api.github.com/repos/mumer119131/ai-clipper/commits/main' -or
            $Headers.Authorization -ne "Bearer $expected" -or $UserAgent -ne 'AI-Clipper-Windows') {
            throw 'Wrong updater request'
        }
        return @{ sha = $commit }
    }
    & $updater -CompletionId $completion
    if ([IO.File]::ReadAllText((Join-Path $fixture 'bin/logs/setup-complete.txt')) -ne $completion.ToString('N')) {
        throw 'The existing saved token did not reach the update check.'
    }
    Write-Host 'PASS: updater reads a CRLF-terminated encrypted token and authenticates the revision check.'
}
finally { Remove-Item -LiteralPath $fixture -Recurse -Force -ErrorAction SilentlyContinue }
