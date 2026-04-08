@echo off
echo.
echo   ========================================
echo     Gravity Claw - Desktop App Installer
echo   ========================================
echo.

:: Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo   [X] Python not found. Install Python 3.10+ from python.org
    pause
    exit /b 1
)
echo   [OK] Python found

:: ── Install directory ──
set INSTALL_DIR=%LOCALAPPDATA%\GravityClaw
echo.
echo   Installing to: %INSTALL_DIR%

if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"

:: Copy tray app files
echo   Copying files...
copy /Y "%~dp0gravityclaw_tray.pyw"   "%INSTALL_DIR%\" >nul
copy /Y "%~dp0GravityClaw.vbs"        "%INSTALL_DIR%\" >nul
copy /Y "%~dp0requirements.txt"       "%INSTALL_DIR%\" >nul
copy /Y "%~dp0gravityclaw-icon.ico"   "%INSTALL_DIR%\" >nul 2>&1
copy /Y "%~dp0gravityclaw-icon.png"   "%INSTALL_DIR%\" >nul 2>&1
echo   [OK] Files copied

:: Install dependencies
echo.
echo   Installing Python dependencies...
pip install -r "%INSTALL_DIR%\requirements.txt" >nul 2>&1
if errorlevel 1 (
    echo   [X] pip install failed
    pause
    exit /b 1
)
echo   [OK] Dependencies installed

:: ── Create shortcuts ──
set VBS_PATH=%INSTALL_DIR%\GravityClaw.vbs
set ICON_PATH=%INSTALL_DIR%\gravityclaw-icon.ico
set STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup

:: Detect real Desktop path (handles OneDrive redirect)
for /f "usebackq tokens=*" %%D in (`powershell -Command "[Environment]::GetFolderPath('Desktop')"`) do set DESKTOP_DIR=%%D

set STARTUP_SHORTCUT=%STARTUP_DIR%\GravityClaw.lnk
set DESKTOP_SHORTCUT=%DESKTOP_DIR%\GravityClaw.lnk

:: Desktop shortcut
echo.
echo   Creating Desktop shortcut...
powershell -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('%DESKTOP_SHORTCUT%'); $sc.TargetPath = 'wscript.exe'; $sc.Arguments = '\"%VBS_PATH%\"'; $sc.WorkingDirectory = '%INSTALL_DIR%'; $sc.Description = 'Gravity Claw AI Orchestration'; if (Test-Path '%ICON_PATH%') { $sc.IconLocation = '%ICON_PATH%' }; $sc.Save()"

if exist "%DESKTOP_SHORTCUT%" (
    echo   [OK] Desktop shortcut created
) else (
    echo   [!] Could not create desktop shortcut
)

:: Startup shortcut (auto-start with Windows)
echo   Creating Startup shortcut...
powershell -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('%STARTUP_SHORTCUT%'); $sc.TargetPath = 'wscript.exe'; $sc.Arguments = '\"%VBS_PATH%\"'; $sc.WorkingDirectory = '%INSTALL_DIR%'; $sc.Description = 'Gravity Claw AI Orchestration'; if (Test-Path '%ICON_PATH%') { $sc.IconLocation = '%ICON_PATH%' }; $sc.Save()"

if exist "%STARTUP_SHORTCUT%" (
    echo   [OK] Startup shortcut created - auto-starts with Windows
) else (
    echo   [!] Could not create startup shortcut
)

echo.
echo   ========================================
echo     Installation complete!
echo.
echo     Install location: %INSTALL_DIR%
echo.
echo     Double-click Gravity Claw on Desktop
echo     to launch. The app will:
echo       1. Start the WSL backend server
echo       2. Start the dashboard dev server
echo       3. Open the dashboard in Edge
echo       4. Sit in system tray for monitoring
echo.
echo     It also auto-starts with Windows.
echo   ========================================
echo.
pause
