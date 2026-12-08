$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$localNode = Join-Path $projectRoot '.tools\node\node.exe'
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$nodeExecutable = if (Test-Path -LiteralPath $localNode) { $localNode } elseif ($nodeCommand) { $nodeCommand.Source } else { $null }
if (-not $nodeExecutable) {
    $runtimePackages = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue | Sort-Object Version -Descending
    foreach ($runtimePackage in $runtimePackages) {
        $candidate = Join-Path $runtimePackage.InstallLocation 'dependencies\node\bin\node.exe'
        if (Test-Path -LiteralPath $candidate) { $nodeExecutable = $candidate; break }
    }
}
if (-not $nodeExecutable) { throw 'Node.js not found. Install Node.js 22 LTS or newer, then run START_COMNGON.cmd again.' }
if ($nodeExecutable -ne $localNode) {
    New-Item -ItemType Directory -Path (Split-Path -Parent $localNode) -Force | Out-Null
    Copy-Item -LiteralPath $nodeExecutable -Destination $localNode
    $nodeExecutable = $localNode
}
$taskTemp = Join-Path $projectRoot '.runtime\tmp'
New-Item -ItemType Directory -Path $taskTemp -Force | Out-Null
$env:TEMP = $taskTemp
$env:TMP = $taskTemp
$env:TMPDIR = $taskTemp
$env:npm_config_cache = Join-Path $projectRoot '.runtime\npm-cache'
if (-not (Test-Path -LiteralPath '.env')) { throw 'Missing .env. See START_HERE.md for first-time setup.' }
if (-not (Test-Path -LiteralPath 'node_modules\tsx')) { throw 'Missing dependencies. See README.md: npm ci.' }
Write-Host 'Starting ComNgon. Keep this window open. Press Ctrl+C to stop services started here.'
Write-Host 'User: http://localhost:3000 | Admin: http://localhost:3001'
& $nodeExecutable scripts/dev.mjs
exit $LASTEXITCODE
