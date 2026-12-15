# One-time setup for the whole FitCheck project (run from the repo root):
#   powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

function Step($m) { Write-Host "`n=== $m ===" -ForegroundColor Cyan }

Step "Backend (Node)"
Push-Location "$root\app\backend";  npm install;  Pop-Location

Step "Mobile / Expo"
Push-Location "$root\app\mobile";   npm install;  Pop-Location

Step "ML service (Python venv)"
Push-Location "$root\app\ml-service"
if (-not (Test-Path .venv)) { py -3.12 -m venv .venv }
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Pop-Location

Step "Glam Bot / Module 4 (Python venv)"
Push-Location "$root\app\module4-glambot"
if (-not (Test-Path .venv)) { py -3.12 -m venv .venv }
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Pop-Location

Step "Env files"
foreach ($d in "app\backend", "app\module4-glambot", "app\mobile") {
  $env = "$root\$d\.env"
  if (-not (Test-Path $env)) { Copy-Item "$root\$d\.env.example" $env; Write-Host "created $d\.env  <- EDIT IT" -ForegroundColor Yellow }
}
Write-Host "`nAlso: install Ollama (https://ollama.com) and run:  ollama pull gemma3:4b" -ForegroundColor Yellow
Write-Host "Also: put Firebase service-account JSON at app\backend\firebase-service-account.json" -ForegroundColor Yellow
