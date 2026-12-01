#!/usr/bin/env bash
set -e

echo "=== 1. Running Backend Unit, Rules, Auth & Concurrency Tests ==="
cd backend
APP_NOW="2026-11-11T15:00:00Z" COMPANY_TIMEZONE="America/Chicago" pytest
cd ..

echo "=== 2. Verifying Rules Report Generation ==="
cd backend
APP_NOW="2026-11-11T15:00:00Z" COMPANY_TIMEZONE="America/Chicago" python -m app.scripts.rules_report > /dev/null
cd ..

echo "=== 3. Running Frontend Production Build Check ==="
cd frontend
npm run build
cd ..

echo "All automated checks passed!"
