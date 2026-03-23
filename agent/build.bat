@echo off
chcp 65001 > nul
echo.
echo ============================================
echo    IOWatch Agent v2.0 - Build
echo ============================================
echo.

:: Vérifier Python
python --version > nul 2>&1
if %errorlevel% neq 0 (
    echo [ERREUR] Python non trouve !
    echo Telecharger : https://python.org/downloads
    echo Cocher "Add Python to PATH" pendant l installation
    pause
    exit /b 1
)

echo [1/4] Installation des dependances...
pip install -r requirements.txt
pip install pyinstaller
echo.

echo [2/4] Nettoyage des anciens builds...
if exist dist rmdir /s /q dist
if exist build rmdir /s /q build
if exist "IOWatch-Agent.spec" del "IOWatch-Agent.spec"
echo.

echo [3/4] Compilation Python vers .exe...
pyinstaller ^
    --onefile ^
    --noconsole ^
    --icon=icon.ico ^
    --name="IOWatch-Agent" ^
    --add-data "icon.ico;." ^
    agent.py
echo.

echo [4/4] Creation de l installeur Inno Setup...
if exist "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" (
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" setup.iss
) else if exist "C:\Program Files\Inno Setup 6\ISCC.exe" (
    "C:\Program Files\Inno Setup 6\ISCC.exe" setup.iss
) else (
    echo [ATTENTION] Inno Setup non trouve
    echo Telecharger : https://jrsoftware.org/isdl.php
    echo Le .exe est disponible dans : dist\IOWatch-Agent.exe
)

echo.
echo ============================================
echo    Build termine !
echo    .exe      : dist\IOWatch-Agent.exe
echo    Installeur: Output\IOWatch-Agent-Setup.exe
echo ============================================
echo.
pause
