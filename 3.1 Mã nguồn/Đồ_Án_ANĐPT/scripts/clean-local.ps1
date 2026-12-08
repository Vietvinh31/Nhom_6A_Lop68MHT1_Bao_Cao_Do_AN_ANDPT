param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$prefix = $projectRoot.TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
if ($Apply) {
  if (Test-Path -LiteralPath (Join-Path $projectRoot '.runtime/postgres/postmaster.pid')) {
    throw 'Dung START_COMNGON.cmd bang Ctrl+C truoc khi don cache.'
  }
  $listeners = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
    Where-Object LocalPort -in 3000,3001,4000,4001
  if ($listeners) { throw 'Dung cac dich vu local truoc khi don cache.' }
}
# Deliberate allow-list: never traverse database, uploaded media, secrets,
# dependencies, tools, source code or the current browser report.
$relativeTargets = @(
  '.runtime/tmp',
  '.runtime/npm-cache', '.runtime/audit-fix-plan.json', '.runtime/dependency-drift.json',
  '.runtime/format.log', '.runtime/format-final.log', '.runtime/format-locale.log',
  '.runtime/update-layout.cjs', '.runtime/ui-strings.json',
  '.runtime/reproduce-upload.ts', '.runtime/storage-info.ts', '.runtime/verify-final-demo.ts',
  '.runtime/upload-reproduction.json', '.runtime/dev-pids.json',
  '.runtime/npm-audit.json', '.runtime/npm-audit-final.json',
  'apps/user-web/.next/cache', 'apps/admin-web/.next/cache',
  'apps/user-web/tsconfig.tsbuildinfo', 'apps/admin-web/tsconfig.tsbuildinfo',
  'dist/scripts/db-constraints.js', 'dist/scripts/reencrypt-demo.js',
  'docs/evidence/cinema-desktop.png', 'docs/evidence/cinema-mobile.png'
)
$targets = @()
foreach ($relativeTarget in $relativeTargets) {
  $fullTarget = [IO.Path]::GetFullPath((Join-Path $projectRoot $relativeTarget))
  if (-not $fullTarget.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Target escapes project: $relativeTarget"
  }
  if (-not (Test-Path -LiteralPath $fullTarget)) { continue }
  # Verify every parent and descendant before recursive deletion; reject links.
  $cursor = $fullTarget
  while ($cursor.Length -gt $projectRoot.Length) {
    if ((Get-Item -LiteralPath $cursor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
      throw "Refusing linked path: $relativeTarget"
    }
    $cursor = [IO.Directory]::GetParent($cursor).FullName
  }
  $item = Get-Item -LiteralPath $fullTarget -Force
  $entries = if ($item.PSIsContainer) { @(Get-ChildItem -LiteralPath $fullTarget -Force -Recurse) } else { @($item) }
  if ($entries | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }) {
    throw "Refusing directory containing links: $relativeTarget"
  }
  $files = @($entries | Where-Object { -not $_.PSIsContainer })
  $bytes = ($files | Measure-Object Length -Sum).Sum
  $targets += [pscustomobject]@{ path = $relativeTarget; fullPath = $fullTarget; files = $files.Count; bytes = [long]$bytes }
}
$targets | Select-Object path,files,@{Name='MB';Expression={[math]::Round($_.bytes / 1MB, 2)}} | Format-Table -AutoSize
if (-not $Apply) { Write-Output 'Dry run only. Add -Apply after stopping the launcher.'; exit 0 }
foreach ($target in $targets) { Remove-Item -LiteralPath $target.fullPath -Recurse -Force }
$report = [ordered]@{
  executedAt = [DateTime]::UtcNow.ToString('o')
  removed = @($targets | Select-Object path,files,bytes)
  totalBytes = [long](($targets | Measure-Object bytes -Sum).Sum)
  preserved = @('.env', '.runtime/postgres', '.runtime/storage', '.runtime/demo', '.runtime/DEMO_ACCESS.md', 'docs/ORIGINAL_README.md', 'node_modules', '.tools')
}
$report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $projectRoot 'docs/evidence/cleanup.json') -Encoding utf8
Write-Output 'Cleanup complete. Report: docs/evidence/cleanup.json'
