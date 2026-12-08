$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force .tools | Out-Null
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Install Node.js 22 LTS first.' }
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) { throw 'Install FFmpeg first: winget install Gyan.FFmpeg; then reopen the terminal.' }
$packager = Join-Path (Get-Location) '.tools/packager.exe'
if (-not (Test-Path -LiteralPath $packager)) {
  Invoke-WebRequest 'https://github.com/shaka-project/shaka-packager/releases/download/v3.9.3/packager-win-x64.exe' -OutFile $packager
}
& $packager --version
Write-Host 'FFmpeg and Shaka Packager are ready.'
