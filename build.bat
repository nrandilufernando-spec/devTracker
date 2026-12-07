@echo off
REM ============================================================================
REM  Builds DevTracker:  backend\target\devtracker.jar
REM  - checks Java (JDK 25+)
REM  - builds the React UI if Node.js is installed (a built UI is already included)
REM  - uses Maven if installed, otherwise downloads a private copy into tools\
REM  Everything is also written to build-log.txt
REM ============================================================================
setlocal EnableDelayedExpansion
cd /d "%~dp0"
set "ROOT=%~dp0"
set "LOG=%ROOT%build-log.txt"
set "MAVEN_VER=3.9.9"
echo DevTracker build started %date% %time% > "%LOG%"

echo.
echo ===== DevTracker build =====
echo.

REM ---------------------------------------------------------------- 1. Java
echo [1/4] Checking Java ...
where java >nul 2>&1
if errorlevel 1 (
  echo.
  echo   Java was NOT found on this computer.
  echo   Install the free JDK 25: https://adoptium.net
  echo   In the installer turn ON "Add to PATH" and "Set JAVA_HOME".
  echo   Or open PowerShell and run:  winget install EclipseAdoptium.Temurin.25.JDK
  echo   Then close this window, open a NEW one and run build.bat again.
  echo ERROR: java not found >> "%LOG%"
  goto :fail
)
java -version >> "%LOG%" 2>&1

set "JVER="
for /f "tokens=3" %%v in ('java -version 2^>^&1 ^| findstr /i "version"') do if not defined JVER set "JVER=%%~v"
set "JMAJOR="
for /f "delims=.-+" %%m in ("!JVER!") do set "JMAJOR=%%m"
echo   Found Java !JVER!
if defined JMAJOR if !JMAJOR! LSS 25 (
  echo.
  echo   Java !JVER! is too old. DevTracker needs Java 25 or newer.
  echo   Install the free JDK 25 from https://adoptium.net and run build.bat again.
  echo ERROR: java too old !JVER! >> "%LOG%"
  goto :fail
)

REM Point JAVA_HOME at the same Java we just checked so Maven uses it too.
set "JH="
for /f "tokens=2 delims==" %%h in ('java -XshowSettings:properties -version 2^>^&1 ^| findstr /c:"java.home"') do set "JH=%%h"
if defined JH set "JAVA_HOME=!JH:~1!"
echo JAVA_HOME=!JAVA_HOME! >> "%LOG%"

if not exist "!JAVA_HOME!\bin\javac.exe" (
  echo.
  echo   Only a Java RUNTIME was found: !JAVA_HOME!
  echo   Building needs the full JDK. Install JDK 25 from https://adoptium.net
  echo ERROR: javac missing in !JAVA_HOME! >> "%LOG%"
  goto :fail
)

REM ---------------------------------------------------------------- 2. React UI
echo.
echo [2/4] React UI ...
where npm >nul 2>&1
if errorlevel 1 (
  echo   Node.js not found - using the UI that is already built. ^(fine^)
  echo npm not found, using prebuilt UI >> "%LOG%"
) else (
  pushd frontend
  echo   npm install ^(adds any new packages, quick if nothing changed^) ...
  call npm install --no-audit --no-fund >> "%LOG%" 2>&1
  echo   npm run build ...
  call npm run build >> "%LOG%" 2>&1
  if errorlevel 1 (
    popd
    echo   React build failed.
    goto :showlog
  )
  popd
  echo   UI built.
)
if not exist "backend\src\main\resources\web\index.html" (
  echo   The built UI is missing ^(backend\src\main\resources\web^). Install Node.js and run again.
  goto :fail
)

REM ---------------------------------------------------------------- 3. Maven
echo.
echo [3/4] Looking for Maven ...
set "MVN="
for /f "delims=" %%m in ('where mvn.cmd 2^>nul') do if not defined MVN set "MVN=%%m"
if not defined MVN if exist "%ROOT%tools\apache-maven-%MAVEN_VER%\bin\mvn.cmd" set "MVN=%ROOT%tools\apache-maven-%MAVEN_VER%\bin\mvn.cmd"
if not defined MVN (
  echo   Maven is not installed - downloading a private copy into tools\ ^(about 9 MB^) ...
  if not exist tools mkdir tools
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/%MAVEN_VER%/apache-maven-%MAVEN_VER%-bin.zip' -OutFile 'tools\maven.zip'; Expand-Archive -Path 'tools\maven.zip' -DestinationPath 'tools' -Force; Remove-Item 'tools\maven.zip'" >> "%LOG%" 2>&1
  if exist "%ROOT%tools\apache-maven-%MAVEN_VER%\bin\mvn.cmd" (
    set "MVN=%ROOT%tools\apache-maven-%MAVEN_VER%\bin\mvn.cmd"
    echo   Maven downloaded.
  ) else (
    echo   Could not download Maven. Check your internet connection,
    echo   or install Maven yourself: https://maven.apache.org/download.cgi
    goto :showlog
  )
)
echo   Using !MVN!
echo MVN=!MVN! >> "%LOG%"

REM ---------------------------------------------------------------- 4. Build jar
echo.
echo [4/4] Building the Java app ...
echo   The FIRST build downloads libraries ^(~80 MB^) and can take a few minutes. Please wait.
pushd backend
REM "clean" removes old UI files from earlier builds, so they don't end up in the jar
call "!MVN!" -B -DskipTests clean package >> "%LOG%" 2>&1
set "MVN_ERR=!errorlevel!"
popd
if not "!MVN_ERR!"=="0" (
  echo   Maven build failed.
  goto :showlog
)
if not exist "backend\target\devtracker.jar" (
  echo   Build finished but devtracker.jar was not created.
  goto :showlog
)

echo.
echo ===== BUILD OK =====
echo   backend\target\devtracker.jar
echo BUILD OK >> "%LOG%"
echo.
choice /c YN /m "Start DevTracker now"
if errorlevel 2 exit /b 0
call "%ROOT%run.bat"
exit /b 0

:showlog
echo.
echo ----- last lines of build-log.txt -----
powershell -NoProfile -Command "Get-Content -Tail 40 -LiteralPath '%LOG%'"
echo ----------------------------------------

:fail
echo.
echo BUILD FAILED. The full log is in build-log.txt
echo.
pause
exit /b 1
