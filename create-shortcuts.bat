@echo off
REM Creates a "DevTracker" shortcut with the DevTracker icon on your Desktop and in the Start menu,
REM like an installed app. Double-click the shortcut to start DevTracker (it runs run.bat).
REM Run this once. Run it again if you move the DevTracker folder.
setlocal
cd /d "%~dp0"
if not exist "%~dp0devtracker.ico" (
  echo devtracker.ico is missing from this folder.
  pause
  exit /b 1
)
set "DT=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d=$env:DT; $ws=New-Object -ComObject WScript.Shell; foreach($f in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))){ $s=$ws.CreateShortcut((Join-Path $f 'DevTracker.lnk')); $s.TargetPath=(Join-Path $d 'run.bat'); $s.WorkingDirectory=$d; $s.IconLocation=(Join-Path $d 'devtracker.ico')+',0'; $s.WindowStyle=7; $s.Description='DevTracker - repos, versions, tests and fixes'; $s.Save(); Write-Host ('  Created: ' + $s.FullName) }"
if errorlevel 1 (
  echo.
  echo Could not create the shortcuts.
  pause
  exit /b 1
)
echo.
echo Done. Start DevTracker from the "DevTracker" icon on your Desktop or in the Start menu.
echo To pin it to the taskbar: right-click DevTracker in the Start menu, then "Pin to taskbar".
echo.
pause
