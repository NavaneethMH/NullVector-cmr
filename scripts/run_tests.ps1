# Run the full TerraSentinel test suite (Windows PowerShell)
# Usage: .\scripts\run_tests.ps1

$root = Split-Path -Parent $PSScriptRoot
$failed = $false

Write-Host "== Backend tests (pytest) ==" -ForegroundColor Green
Push-Location "$root\backend"
$env:PYTHONPATH = "$root\backend"
python -m pytest
if ($LASTEXITCODE -ne 0) { $failed = $true }
Pop-Location

Write-Host "== Frontend tests (vitest) ==" -ForegroundColor Green
Push-Location "$root\frontend"
npm test
if ($LASTEXITCODE -ne 0) { $failed = $true }
Write-Host "== Frontend type-check + build ==" -ForegroundColor Green
npm run build
if ($LASTEXITCODE -ne 0) { $failed = $true }
Pop-Location

if ($failed) {
  Write-Host "Some checks FAILED" -ForegroundColor Red
  exit 1
}
Write-Host "All checks passed" -ForegroundColor Green
