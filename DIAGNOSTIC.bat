@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================
echo   DIAGNOSTIC ARD Kaolack Climat
echo ========================================
echo.
echo [1] Dossier courant :
cd
echo.
echo [2] Python :
where python 2>nul
python --version 2>nul
if errorlevel 1 (
  echo *** Python introuvable. Installez python.org et cochez "Add to PATH"
  pause
  exit /b 1
)
echo.
echo [3] Fichiers cles :
if exist "data\points.json" (echo   OK data\points.json) else (echo   MANQUANT data\points.json)
if exist "data\abcmap\catalogue.json" (echo   OK data\abcmap\catalogue.json) else (echo   MANQUANT abcmap)
if exist "data\nasa\region_de_kaolack.json" (echo   OK data\nasa\...) else (echo   MANQUANT nasa)
if exist "server\app.py" (echo   OK server\app.py) else (echo   MANQUANT server)
if exist "scripts\build_offline_apis.py" (echo   OK scripts\build_offline_apis.py) else (echo   MANQUANT script)
echo.
echo [4] Test import script :
python -c "print('Python OK')"
echo.
echo [5] Test NASA offline (1 ligne) :
python scripts\build_offline_apis.py --only region --sources nasa --resume --sleep 1
echo.
echo [6] Si message 429 Open-Meteo : quota du jour epuise, reessayer demain.
echo     NASA doit fonctionner meme si Archive est bloque.
echo.
pause
