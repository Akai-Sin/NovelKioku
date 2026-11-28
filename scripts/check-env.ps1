$ErrorActionPreference = 'Stop'
$failed = $false
foreach ($tool in @('node', 'npm', 'pnpm', 'git')) {
  if (Get-Command $tool -ErrorAction SilentlyContinue) {
    Write-Host "$tool : $(& $tool --version)"
    if ($LASTEXITCODE -ne 0) { $failed = $true }
  } else {
    Write-Warning "$tool not found on PATH"
    $failed = $true
  }
}
if (Get-Command node -ErrorAction SilentlyContinue) {
  $major = & node -p 'process.versions.node.split(".")[0]'
  if ($major -ne '24') { Write-Warning 'Use Node.js 24 LTS'; $failed = $true }
}
if (Get-Command pnpm -ErrorAction SilentlyContinue) {
  if ((& pnpm --version) -ne '11.29.0') { Write-Warning 'Use pnpm 11.29.0'; $failed = $true }
}
if ($failed) { exit 1 }
Write-Host 'Environment check passed.'
