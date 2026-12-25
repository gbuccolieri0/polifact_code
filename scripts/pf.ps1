# VotoChiaro (progetto GCP polifact) — Comandi Rapidi PowerShell (deploy-fe, deploy-be, deploy-worker, deploy-all, deploy-full, logs-be, logs-worker)
# Per attivarli per sempre in ogni terminale PowerShell/VS Code:
#   New-Item -ItemType File -Path $PROFILE -Force | Out-Null; Add-Content $PROFILE '. "c:\Progetto sito\politics_site\polifact_code\scripts\pf.ps1"'

$Global:PF_ROOT = "c:\Progetto sito\politics_site\polifact_code"
$Global:PF_PROJECT = "polifact"
$Global:PF_REGION = "europe-west8"
$Global:PF_WORKER_URL = "https://polifact-worker-992714687954.europe-west8.run.app"
$Global:PF_BUCKET = "polifact-temp-media-992714687954"

function deploy-fe {
    Write-Host ">>> Deploy Frontend VotoChiaro (Firebase Hosting -> votochiaro.app)..." -ForegroundColor Cyan
    Push-Location "$Global:PF_ROOT\frontend"
    try {
        npm run build
        if ($LASTEXITCODE -eq 0) {
            firebase deploy --only hosting
        }
    } finally {
        Pop-Location
    }
}

function deploy-be {
    Write-Host ">>> Deploy Backend VotoChiaro (Cloud Run polifact-api)..." -ForegroundColor Cyan
    Push-Location "$Global:PF_ROOT\backend"
    try {
        gcloud run deploy polifact-api --source . --region $Global:PF_REGION --allow-unauthenticated --min-instances 0 --max-instances 5 --memory 512Mi --set-env-vars="GOOGLE_CLOUD_PROJECT=$Global:PF_PROJECT,GOOGLE_CLOUD_LOCATION=global,DEV_ALLOW_ANONYMOUS=false,ADMIN_EMAILS=buccolieri79@gmail.com,WORKER_URL=$Global:PF_WORKER_URL"
    } finally {
        Pop-Location
    }
}

function deploy-worker {
    Write-Host ">>> Deploy Video Worker VotoChiaro (Cloud Run polifact-worker)..." -ForegroundColor Cyan
    Push-Location "$Global:PF_ROOT\backend"
    try {
        gcloud run deploy polifact-worker --source ./worker --region $Global:PF_REGION --no-allow-unauthenticated --min-instances 0 --max-instances 5 --memory 1Gi --timeout 300 --set-env-vars="GOOGLE_CLOUD_PROJECT=$Global:PF_PROJECT,GOOGLE_CLOUD_LOCATION=global,TEMP_MEDIA_BUCKET=$Global:PF_BUCKET"
    } finally {
        Pop-Location
    }
}

function deploy-all {
    deploy-be
    if ($LASTEXITCODE -eq 0) {
        deploy-fe
    }
}

function deploy-full {
    deploy-worker
    if ($LASTEXITCODE -eq 0) {
        deploy-be
    }
    if ($LASTEXITCODE -eq 0) {
        deploy-fe
    }
}

function logs-be {
    param([int]$Limit = 30)
    gcloud run services logs read polifact-api --region $Global:PF_REGION --limit $Limit
}

function logs-worker {
    param([int]$Limit = 30)
    gcloud run services logs read polifact-worker --region $Global:PF_REGION --limit $Limit
}

function pf-help {
    Write-Host "Comandi rapidi VotoChiaro disponibili:" -ForegroundColor Green
    Write-Host "  deploy-fe      -> Build React + deploy Firebase Hosting (votochiaro.app)"
    Write-Host "  deploy-be      -> Deploy Backend polifact-api su Cloud Run"
    Write-Host "  deploy-worker  -> Deploy Worker video polifact-worker su Cloud Run"
    Write-Host "  deploy-all     -> Deploy Backend + Frontend in sequenza"
    Write-Host "  deploy-full    -> Deploy Worker + Backend + Frontend in sequenza"
    Write-Host "  logs-be        -> Ultimi 30 log di polifact-api"
    Write-Host "  logs-worker    -> Ultimi 30 log di polifact-worker"
}
