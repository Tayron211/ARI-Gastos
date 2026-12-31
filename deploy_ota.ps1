# ARI-CONTROL — Publicador rápido OTA (Web + Respaldo Offline APK + Novedades)
# No borra datos, no toca D1 ni localStorage. Solo actualiza buildId, changelog, assets y despliega.
param(
  [string]$VersionName = "3.6.0-mesa",
  [string]$Notes = "Actualización OTA de interfaz y lógica",
  [string[]]$Changelog = @(),
  [switch]$SkipDeploy
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$buildId = (Get-Date -Format "yyyyMMdd-HHmmss")

if ($Changelog.Count -eq 0) {
  $Changelog = @($Notes)
}

$manifest = @{
  buildId = $buildId
  versionName = $VersionName
  updatedAt = (Get-Date -Format "o")
  notes = $Notes
  changelog = $Changelog
  autoApplyWhenIdle = $false
} | ConvertTo-Json -Depth 4

Set-Content -Path (Join-Path $root "ota-manifest.json") -Value $manifest -Encoding UTF8
Write-Host "[OTA] buildId actualizado -> $buildId ($VersionName)" -ForegroundColor Cyan

# Sincronizar respaldo offline en android_app/assets
$assetsDir = Join-Path $root "android_app\assets"
if (Test-Path $assetsDir) {
  Copy-Item (Join-Path $root "*.html") $assetsDir -Force
  Copy-Item (Join-Path $root "sw.js") $assetsDir -Force
  Copy-Item (Join-Path $root "ota-manifest.json") $assetsDir -Force
  Copy-Item (Join-Path $root "css\*") (Join-Path $assetsDir "css") -Force
  Copy-Item (Join-Path $root "js\*") (Join-Path $assetsDir "js") -Force
  Write-Host "[OTA] android_app/assets sincronizado." -ForegroundColor Green
}

if (-not $SkipDeploy) {
  Write-Host "[OTA] Desplegando a Cloudflare Pages..." -ForegroundColor Yellow
  npx wrangler pages deploy . --project-name=ari-gastos
  if ($LASTEXITCODE -ne 0) { throw "Cloudflare Pages deploy failed" }

  Write-Host "[GIT] Sincronizando cambios automáticamente con GitHub (origin main)..." -ForegroundColor Cyan
  git -c safe.directory='*' add -A
  $status = git -c safe.directory='*' status --porcelain
  if ($status) {
    git -c safe.directory='*' commit -m "chore(release): $VersionName - $Notes"
    git -c safe.directory='*' push origin main
    Write-Host "[GIT] Cambios subidos a GitHub correctamente." -ForegroundColor Green
  } else {
    Write-Host "[GIT] Sin cambios pendientes para subir a GitHub." -ForegroundColor Gray
  }
}
