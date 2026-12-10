@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo ========================================
echo   ARD Kaolack — Demarrage serveur
echo ========================================
echo.

where py >nul 2>&1
if %ERRORLEVEL%==0 (
  py -3 run.py
  goto end
)

where python >nul 2>&1
if %ERRORLEVEL%==0 (
  python run.py
  goto end
)

where python3 >nul 2>&1
if %ERRORLEVEL%==0 (
  python3 run.py
  goto end
)

echo *** Python introuvable ***
echo Installez https://www.python.org/downloads/
echo Cochez "Add python.exe to PATH" a l'installation.
echo.
pause
exit /b 1

:end
echo.
if errorlevel 1 (
  echo Echec du demarrage — voir le message ci-dessus.
  pause
)
