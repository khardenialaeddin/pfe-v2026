@echo off
chcp 65001 > nul
cd /d "%~dp0"
set "PYTHON_CMD="
echo.
echo ============================================
echo    IOWatch Agent v3.0 - Build avec GUI
echo ============================================
echo.

python --version > nul 2>&1
if %errorlevel% equ 0 set "PYTHON_CMD=python"

if not defined PYTHON_CMD (
    python3 --version > nul 2>&1
    if %errorlevel% equ 0 set "PYTHON_CMD=python3"
)

if not defined PYTHON_CMD (
    if exist "%LocalAppData%\Microsoft\WindowsApps\python.exe" (
        set "PYTHON_CMD=%LocalAppData%\Microsoft\WindowsApps\python.exe"
    )
)

if not defined PYTHON_CMD (
    echo [ERREUR] Python non trouve !
    echo Installe Python 3.11 puis coche "Add Python to PATH"
    pause
    exit /b 1
)

echo [1/4] Installation des dependances...
"%PYTHON_CMD%" -m pip install -r Requirements.txt
"%PYTHON_CMD%" -m pip install pyinstaller
echo.

echo [2/4] Nettoyage...
if exist dist rmdir /s /q dist
if exist build rmdir /s /q build
if exist "IOWatch-Agent.spec" del "IOWatch-Agent.spec"
echo.

echo [3/4] Compilation Python vers .exe (avec interface graphique)...
"%PYTHON_CMD%" -m PyInstaller ^
    --onefile ^
    --windowed ^
    --icon=icon.ico ^
    --name="IOWatch-Agent" ^
    agent.py
echo.

echo [4/4] Creation installeur Inno Setup...
if exist "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" (
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" setup.iss
) else if exist "C:\Program Files\Inno Setup 6\ISCC.exe" (
    "C:\Program Files\Inno Setup 6\ISCC.exe" setup.iss
) else (
    echo [ATTENTION] Inno Setup non trouve
    echo .exe disponible dans : dist\IOWatch-Agent.exe
)

echo.
echo ============================================
echo    Build termine !
echo    .exe      : dist\IOWatch-Agent.exe
echo    Installeur: Output\IOWatch-Agent-Setup.exe
echo ============================================
pause
