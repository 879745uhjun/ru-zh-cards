@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo [ERROR] csc.exe not found: %CSC%
  pause
  exit /b 1
)

set "APP=%~dp0.."
set "DIST=%APP%\dist\RuZhCards"
set "OUT=%~dp0..\dist"
for %%i in ("%OUT%") do set "OUT=%%~fi"
set "PAYLOAD=%~dp0payload.zip"

echo [1/5] check app build...
if not exist "%DIST%\RuZhCards.exe" (
  echo [ERROR] missing %DIST%\RuZhCards.exe - run app-desktop\build.cmd first
  pause
  exit /b 1
)

echo [2/5] build update.json...
node "%APP%\..\build-update-manifest.js"
if errorlevel 1 (
  echo [ERROR] build-update-manifest.js failed
  pause
  exit /b 1
)

echo [3/5] pack payload.zip...
if exist "%PAYLOAD%" del /q "%PAYLOAD%"
powershell -NoProfile -Command "Compress-Archive -Path '%DIST%\*' -DestinationPath '%PAYLOAD%' -CompressionLevel Optimal -Force"
if not exist "%PAYLOAD%" (
  echo [ERROR] Compress-Archive failed
  pause
  exit /b 1
)

echo [4/5] read version...
node -e "const fs=require('fs');const m=fs.readFileSync(process.argv[1],'utf8').match(/current[^0-9]+([0-9.]+)/);process.stdout.write(m?m[1]:'0')" "%DIST%\www\data\versions.js" > "%TEMP%\rzver.txt"
set /p VER=<"%TEMP%\rzver.txt"
set "SETUP=%OUT%\RuZhCards-Setup-!VER!.exe"
echo    version = !VER!

echo [5/5] compile installer...
"%CSC%" /nologo /target:winexe /platform:anycpu /optimize+ ^
  /out:"!SETUP!" ^
  /win32icon:"%APP%\app.ico" ^
  /resource:"%PAYLOAD%",payload.zip ^
  /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll ^
  /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll ^
  "%~dp0Setup.cs"
if errorlevel 1 (
  echo [ERROR] compile installer failed
  pause
  exit /b 1
)

echo.
echo   installer : !SETUP!
echo   version   : !VER!
echo.
echo   usage:
echo     "!SETUP!"                   install
echo     "!SETUP!" --silent          silent install
echo     "!SETUP!" --dir=D:\SomeDir  custom folder
echo     "!SETUP!" --uninstall       uninstall
echo.
pause
