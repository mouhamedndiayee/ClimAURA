# Sauvegarde du cache climatique ARD (Windows)
# Usage : powershell -File deploy\backup-cache.ps1

$Root = Split-Path -Parent $PSScriptRoot
$Cache = Join-Path $Root "server\cache"
$Dest = Join-Path $Root "backups"
New-Item -ItemType Directory -Force -Path $Dest | Out-Null
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$Archive = Join-Path $Dest "cache_climat_$Stamp.zip"

if (-not (Test-Path $Cache)) {
  Write-Error "Pas de dossier cache : $Cache"
  exit 1
}

Compress-Archive -Path (Join-Path $Cache "*") -DestinationPath $Archive -Force
# garder 14 archives
Get-ChildItem $Dest -Filter "cache_climat_*.zip" | Sort-Object LastWriteTime -Descending |
  Select-Object -Skip 14 | Remove-Item -Force
Write-Host "Sauvegarde : $Archive"
