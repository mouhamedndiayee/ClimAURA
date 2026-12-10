@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo ========================================
echo   Open-Meteo Archive 30 ans
echo   (respecter le quota — peut prendre 1h+)
echo ========================================
echo.
echo 1) Region seule...
py -3 scripts/ 2>nul || python scripts/build_offline_apis.py --only region --sources archive --years 30 --sleep 8 --resume
if errorlevel 1 (
  echo Echec region. Si message 429 : reessayez demain.
  pause
  exit /b 1
)
echo.
echo 2) Tous les points...
py -3 scripts/ 2>nul || python scripts/build_offline_apis.py --sources archive --years 30 --sleep 8 --resume
echo.
echo Termine. Fichiers dans data\openmeteopause
