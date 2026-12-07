@echo off
REM Starts DevTracker: the local server plus a Chrome (or Edge) app window. Closing the window stops it.
cd /d "%~dp0"
if not exist backend\target\devtracker.jar (
  echo devtracker.jar has not been built yet - running build.bat first ...
  echo.
  call "%~dp0build.bat"
  exit /b
)
REM javaw = no console window. Startup messages/errors go to app-log.txt in this folder.
REM To use a specific browser add:  -Ddevtracker.browser="C:\path\to\chrome.exe"
REM To keep your data somewhere else add:  -Ddevtracker.data="D:\DevTrackerData"
REM -XX:+AutoCreateSharedArchive -XX:SharedArchiveFile=...  saves the loaded Java classes to devtracker.jsa on the
REM   first run, so later starts are faster (made again automatically after a rebuild).
start "" javaw -XX:+AutoCreateSharedArchive -XX:SharedArchiveFile="%~dp0devtracker.jsa" -Ddevtracker.log="%~dp0app-log.txt" -jar backend\target\devtracker.jar
