@echo off
chcp 65001 > nul
cd /d "%~dp0"
set "PYTHON_CMD="

echo.
echo ===================================================
echo     IOWatch - Build Production
echo ===================================================
echo   Agent   : onefile   (fenetre Tkinter)
echo   Launcher: onedir    (demarrage ultra-rapide)
echo   Setup   : Inno Setup LZMA/ultra
echo ===================================================
echo.

python --version > nul 2>&1
if %errorlevel% equ 0 (
    set "PYTHON_CMD=python"
    goto :found_python
)
python3 --version > nul 2>&1
if %errorlevel% equ 0 (
    set "PYTHON_CMD=python3"
    goto :found_python
)
echo [ERREUR] Python non trouve !
pause
exit /b 1

:found_python
echo Python trouve : %PYTHON_CMD%
echo.

echo [1/6] Installation des dependances...
"%PYTHON_CMD%" -m pip install -r Requirements.txt -q
"%PYTHON_CMD%" -m pip install pyinstaller -q
echo.

echo [2/6] Nettoyage complet...
if exist dist rmdir /s /q dist
if exist build rmdir /s /q build
if exist __pycache__ rmdir /s /q __pycache__
echo      Nettoyage OK
echo.

echo [3/6] Compilation IOWatch-Agent.exe (onefile)...
"%PYTHON_CMD%" -m PyInstaller --onefile --windowed --icon=icon.ico --name=IOWatch-Agent agent.py --noconfirm
if not exist "dist\IOWatch-Agent.exe" (
    echo [ERREUR] Compilation agent echouee !
    pause
    exit /b 1
)
echo      OK: dist\IOWatch-Agent.exe
echo.

echo [4/6] Compilation IOWatch-Launcher (onedir = demarrage rapide)...
"%PYTHON_CMD%" -m PyInstaller IOWatch-Launcher.spec --noconfirm
if not exist "dist\IOWatch-Launcher\IOWatch-Launcher.exe" (
    echo [ERREUR] Compilation launcher echouee !
    pause
    exit /b 1
)
echo      OK: dist\IOWatch-Launcher\ (mode onedir)
echo.

echo [5/6] Verification des tailles...
echo      --- Agent ---
for %%F in ("dist\IOWatch-Agent.exe") do echo      Taille: %%~zF octets
echo      --- Launcher ---
for %%F in ("dist\IOWatch-Launcher\IOWatch-Launcher.exe") do echo      Taille EXE: %%~zF octets
echo.

echo [6/6] Creation installeur Inno Setup...
set "ISCC="
if exist "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" set "ISCC=C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
if exist "C:\Program Files\Inno Setup 6\ISCC.exe" set "ISCC=C:\Program Files\Inno Setup 6\ISCC.exe"

if not defined ISCC (
    echo [ATTENTION] Inno Setup non trouve
    echo Les .exe sont dans : dist\
    goto :fin
)

"%ISCC%" setup.iss

if exist "Output\IOWatch-Agent-Setup.exe" (
    echo.
    for %%F in ("Output\IOWatch-Agent-Setup.exe") do echo      Setup: %%~zF octets
    echo      OK: Output\IOWatch-Agent-Setup.exe
) else (
    echo [ERREUR] Inno Setup a echoue
)

:fin
echo.
echo ===================================================
echo            BUILD PRODUCTION TERMINE
echo ===================================================
echo   Agent   : dist\IOWatch-Agent.exe
echo   Launcher: dist\IOWatch-Launcher\ (onedir)
echo   Setup   : Output\IOWatch-Agent-Setup.exe
echo ===================================================
echo.
pause