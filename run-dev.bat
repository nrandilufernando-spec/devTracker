@echo off
REM Development mode: React hot-reload (Vite) shown in the app window.
REM Edit files in frontend\src and the window updates instantly.
REM Java changes need:  cd backend  then  mvn -q package  and restart this script.
cd /d "%~dp0"
if not exist backend\target\devtracker.jar (
  echo Build once first with build.bat
  pause
  exit /b 1
)
pushd frontend
call npm install --no-audit --no-fund
popd
start "DevTracker UI - Vite dev server" cmd /k "cd frontend && npm run dev"
echo Waiting for the Vite dev server ...
timeout /t 5 /nobreak >nul
REM Uses a separate data folder so testing does not touch your real data
java -Ddevtracker.devUrl=http://localhost:5173 -Ddevtracker.data="%USERPROFILE%\DevTracker-data-dev" -jar backend\target\devtracker.jar
