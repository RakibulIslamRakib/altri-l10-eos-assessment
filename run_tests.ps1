$ErrorActionPreference = "Stop"

Write-Host "=== 1. Running Backend Unit, Rules, Auth & Concurrency Tests ==="
Push-Location backend
$env:APP_NOW = "2026-11-11T15:00:00Z"
$env:COMPANY_TIMEZONE = "America/Chicago"
./.venv/Scripts/pytest
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Pop-Location

Write-Host "=== 2. Verifying Rules Report Generation ==="
Push-Location backend
./.venv/Scripts/python -m app.scripts.rules_report | Out-Null
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Pop-Location

Write-Host "=== 3. Running Frontend Production Build Check ==="
Push-Location frontend
cmd /c "npm run build"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Pop-Location

Write-Host "All automated checks passed!"
