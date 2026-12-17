# Starts every service in its own window (run from the repo root):
#   powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1
$root = Split-Path -Parent $PSScriptRoot

function Launch($title, $dir, $cmd) {
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle='$title'; Set-Location '$dir'; $cmd"
}

Launch "Backend :5000"   "$root\app\backend"           "npm start"
Launch "ML service :8000" "$root\app\ml-service"       ".\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000"
Launch "Glam Bot :8001"  "$root\app\module4-glambot"   ".\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8001"
Launch "Expo app"        "$root\app\mobile"            "npm start"
Launch "Web prototype :5500" "$root"                   "npx --yes serve -l 5500 ."

Write-Host "Started. Health checks:" -ForegroundColor Green
Write-Host "  http://localhost:5000/api/health   http://localhost:8000/health   http://localhost:8001/api/chat/health"
