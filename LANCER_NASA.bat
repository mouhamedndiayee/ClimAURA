@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo ========================================
echo   NASA POWER — 44 points (offline)
echo ========================================
echo.
py -3 scripts/ 2>nul || python scripts/build_offline_apis.py --sources nasa --resume --sleep 2
if errorlevel 1 (
  echo.
  echo Echec. Verifiez que Python est installe : python --version
  pause
  exit /b 1
)
echo.
echo Termine. Fichiers dans data
asapause
