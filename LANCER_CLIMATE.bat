@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo ========================================
echo   Projections CMIP (region)
echo ========================================
echo.
py -3 scripts/ 2>nul || python scripts/build_offline_apis.py --only region --sources climate --sleep 10 --resume
echo.
echo Termine. Fichiers dans data\climatepause
