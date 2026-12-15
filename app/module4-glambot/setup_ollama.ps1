
# FitCheck Glam Bot - Ollama Automatic Setup
# Installs Ollama, starts the service, downloads Gemma 3 4B,
# and verifies that the model is available.

$ErrorActionPreference = "Stop"

$Model = "gemma3:4b"
$InstallerUrl = "https://ollama.com/download/OllamaSetup.exe"
$InstallerPath = Join-Path $env:TEMP "OllamaSetup.exe"

Write-Host "`n===== FitCheck Glam Bot Ollama Setup =====" -ForegroundColor Cyan

# 1. Check whether Ollama is installed
$Ollama = Get-Command ollama -ErrorAction SilentlyContinue

if (-not $Ollama) {
    Write-Host "`nOllama not found. Downloading installer..." -ForegroundColor Yellow

    Invoke-WebRequest -Uri $InstallerUrl -OutFile $InstallerPath

    Write-Host "Installing Ollama..." -ForegroundColor Yellow

    $Process = Start-Process -FilePath $InstallerPath `
        -ArgumentList "/VERYSILENT" -Wait -PassThru

    if ($Process.ExitCode -ne 0) {
        throw "Ollama installer failed. Please install Ollama manually and rerun this script."
    }

    # Refresh PATH in this PowerShell session
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
                [Environment]::GetEnvironmentVariable("Path", "User")

    $Ollama = Get-Command ollama -ErrorAction SilentlyContinue

    if (-not $Ollama) {
        throw "Ollama installation completed, but the command is not available. Restart PowerShell and rerun this script."
    }
}
else {
    Write-Host "Ollama is already installed." -ForegroundColor Green
}

# 2. Start Ollama if its API is not responding
try {
    Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 3 | Out-Null
    Write-Host "Ollama service is already running." -ForegroundColor Green
}
catch {
    Write-Host "Starting Ollama service..." -ForegroundColor Yellow

    Start-Process -FilePath $Ollama.Source -ArgumentList "serve" `
        -WindowStyle Hidden

    $Ready = $false

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 2

        try {
            Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" `
                -TimeoutSec 3 | Out-Null
            $Ready = $true
            break
        }
        catch {}
    }

    if (-not $Ready) {
        throw "Ollama service did not start. Check whether another process is using port 11434."
    }
}

# 3. Check whether Gemma 3 4B is already downloaded
$Models = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags"

$ModelExists = $Models.models | Where-Object {
    $_.name -eq $Model -or $_.name -eq "$Model:latest"
}

if (-not $ModelExists) {
    Write-Host "`nDownloading $Model. This may take some time..." -ForegroundColor Yellow

    & $Ollama.Source pull $Model

    if ($LASTEXITCODE -ne 0) {
        throw "Model download failed."
    }
}
else {
    Write-Host "$Model is already downloaded." -ForegroundColor Green
}

# 4. Verify model availability
$FinalModels = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags"

$Verified = $FinalModels.models | Where-Object {
    $_.name -eq $Model -or $_.name -eq "$Model:latest"
}

if (-not $Verified) {
    throw "Model verification failed."
}

Write-Host "`nSUCCESS! Ollama and $Model are ready." -ForegroundColor Green
Write-Host "Ollama API: http://127.0.0.1:11434" -ForegroundColor Cyan
Write-Host "You can now start the Glam Bot backend." -ForegroundColor Cyan
