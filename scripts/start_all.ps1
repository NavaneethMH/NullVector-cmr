# Start TerraSentinel for a local demo (Windows PowerShell)
# Usage: .\scripts\start_all.ps1
# Requires PostgreSQL + PostGIS already configured (see README section 5).

$root = Split-Path -Parent $PSScriptRoot

Write-Host "Starting TerraSentinel..." -ForegroundColor Green

# Backend in a new window
Start-Process powershell -ArgumentList "-NoExit", "-Command",
  "`$env:PYTHONPATH='$root\backend'; Set-Location '$root\backend'; python -m uvicorn app.main:app --host 127.0.0.1 --port 8000" `
  -WindowStyle Normal

Start-Sleep -Seconds 2

# Frontend in a new window
Start-Process powershell -ArgumentList "-NoExit", "-Command",
  "Set-Location '$root\frontend'; npm run dev" `
  -WindowStyle Normal

Write-Host ""
Write-Host "Backend:  http://127.0.0.1:8000/docs" -ForegroundColor Cyan
Write-Host "Frontend: http://localhost:5173" -ForegroundColor Cyan
