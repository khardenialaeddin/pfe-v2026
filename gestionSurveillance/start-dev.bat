@echo off
echo ========================================
echo   Demarrage du serveur Angular
echo   avec Live Reload active
echo ========================================
echo.

cd /d "%~dp0"

echo Verification de Node.js...
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERREUR: Node.js n'est pas installe ou pas dans le PATH
    pause
    exit /b 1
)

echo Verification de Angular CLI...
where ng >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo Installation des dependances...
    call npm install
)

echo.
echo Demarrage du serveur avec Live Reload...
echo URL: http://localhost:4200
echo.
echo Appuyez sur Ctrl+C pour arreter le serveur
echo.

call ng serve --configuration development --poll=3000 --host=localhost --port=4200

pause
