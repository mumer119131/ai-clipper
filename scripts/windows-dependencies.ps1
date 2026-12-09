function Test-AppDependencies([string]$NodeExecutable) {
    # A CLI file can exist even when the pnpm links or generated client are incomplete.
    if (!(Test-Path -LiteralPath 'node_modules/next/dist/bin/next') -or
        !(Test-Path -LiteralPath 'node_modules/prisma/build/index.js')) { return $false }
    $probe = @'
try {
    const { createRequire } = require('node:module');
    createRequire(require.resolve('prisma/package.json'))('@prisma/engines');
    createRequire(require.resolve('@prisma/client/package.json')).resolve('.prisma/client/schema.prisma');
    require('next/package.json');
} catch (error) {
    console.log(error.message);
    process.exitCode = 1;
}
'@
    & $NodeExecutable '-e' $probe | Out-Host
    return $LASTEXITCODE -eq 0
}
