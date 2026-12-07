@echo off
REM Makes a stand-alone Windows program: dist\DevTracker\DevTracker.exe
REM (includes its own Java runtime, so it runs on PCs without Java installed).
REM Needs a JDK 25+ (jpackage comes with it). Run build.bat first.
setlocal
cd /d "%~dp0"
if not exist backend\target\devtracker.jar (
  echo Run build.bat first.
  exit /b 1
)
if exist build\jpackage-input rmdir /s /q build\jpackage-input
if exist dist\DevTracker rmdir /s /q dist\DevTracker
mkdir build\jpackage-input
copy /y backend\target\devtracker.jar build\jpackage-input\ >nul

jpackage --type app-image --name DevTracker --app-version 1.0.0 ^
  --input build\jpackage-input --main-jar devtracker.jar --main-class com.devtracker.Launcher ^
  --dest dist --java-options "-Xmx512m" --icon devtracker.ico
if errorlevel 1 (
  echo jpackage failed.
  exit /b 1
)
echo.
echo Done: dist\DevTracker\DevTracker.exe
echo Copy the whole dist\DevTracker folder anywhere and make a desktop shortcut to DevTracker.exe.
echo.
echo Want a real installer (.exe/.msi with Start-menu shortcut)? Install the WiX Toolset and run:
echo   jpackage --type msi --name DevTracker --input build\jpackage-input --main-jar devtracker.jar --main-class com.devtracker.Launcher --dest dist --win-shortcut --win-menu --icon devtracker.ico
