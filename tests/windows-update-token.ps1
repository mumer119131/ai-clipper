# Run with PowerShell. Uses a fake token and mocks GitHub.
class PrivateRepositoryException : System.Exception {
    [object]$Response = @{ StatusCode = 404 }
}

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('clipper-token-test-' + [guid]::NewGuid().ToString('N'))
try {
    $expected = 'github_pat_test_fixture'
    $fixtureRevision = 'a' * 40
    foreach ($dir in @('scripts', 'bin/node', 'bin/logs', '.next')) {
        [void][IO.Directory]::CreateDirectory((Join-Path $fixture $dir))
    }
    $updater = Join-Path $fixture 'scripts/windows-update.ps1'
    Copy-Item -LiteralPath (Join-Path $root 'scripts/windows-update.ps1') -Destination $updater
    [IO.File]::WriteAllText((Join-Path $fixture 'bin/node/node.exe'), '')
    [IO.File]::WriteAllText((Join-Path $fixture '.next/BUILD_ID'), 'fixture')
    [IO.File]::WriteAllText((Join-Path $fixture 'bin/updated-commit.txt'), $fixtureRevision)
    $tokenFile = Join-Path $fixture 'bin/github-update-token.txt'
    $encrypted = ConvertTo-SecureString $expected -AsPlainText -Force | ConvertFrom-SecureString
    function Invoke-RestMethod {
        param($Uri, $Headers, $UserAgent, [switch]$UseBasicParsing, $TimeoutSec)
        if ($Uri -ne 'https://api.github.com/repos/mumer119131/ai-clipper/commits/main' -or
            $UserAgent -ne 'AI-Clipper-Windows') { throw 'Wrong updater request' }
        $calls.Add([bool]$Headers.Authorization)
        if (!$isPrivate) {
            if ($Headers.Authorization) { throw 'Public requests must not send a token.' }
        }
        elseif (!$Headers.Authorization) { throw [PrivateRepositoryException]::new() }
        elseif ($Headers.Authorization -ne "Bearer $expected") { throw 'Wrong authenticated request.' }
        return @{ sha = $fixtureRevision }
    }

    foreach ($scenario in @('public', 'public-with-unreadable-token', 'private')) {
        $isPrivate = $scenario -eq 'private'
        $calls = New-Object 'System.Collections.Generic.List[bool]'
        if ($isPrivate) { [IO.File]::WriteAllText($tokenFile, $encrypted + [char]13 + [char]10) }
        elseif ($scenario -eq 'public-with-unreadable-token') { [IO.File]::WriteAllText($tokenFile, 'invalid') }
        $completion = [guid]::NewGuid()
        & $updater -CompletionId $completion
        $completionFile = Join-Path $fixture 'bin/logs/setup-complete.txt'
        if (![IO.File]::Exists($completionFile) -or [IO.File]::ReadAllText($completionFile) -ne $completion.ToString('N')) {
            throw "The update check did not complete for $scenario."
        }
        $expectedCalls = if ($isPrivate) { 'False,True' } else { 'False' }
        if (($calls -join ',') -ne $expectedCalls) { throw "Wrong request sequence for $scenario." }
        Write-Host "PASS: $scenario"
    }
}
finally { Set-Location -LiteralPath $root; Remove-Item -LiteralPath $fixture -Recurse -Force -ErrorAction SilentlyContinue }
