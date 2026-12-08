@echo off
setlocal
cd /d "%~dp0"

set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo [ERROR] csc.exe not found: %CSC%
  pause
  exit /b 1
)

set "ROOT=%~dp0.."
set "OUT=%~dp0dist\RuZhCards"
set "WWW=%OUT%\www"
if not exist "%OUT%" mkdir "%OUT%"

echo [1/4] copy runtime dlls...
copy /Y "%~dp0lib\Microsoft.Web.WebView2.Core.dll" "%OUT%\" >nul
copy /Y "%~dp0lib\Microsoft.Web.WebView2.WinForms.dll" "%OUT%\" >nul
copy /Y "%~dp0lib\WebView2Loader.dll" "%OUT%\" >nul
copy /Y "%~dp0app.ico" "%OUT%\" >nul

echo [2/4] compile exe...
"%CSC%" /nologo /target:winexe /platform:x64 /optimize+ ^
  /out:"%OUT%\RuZhCards.exe" ^
  /win32icon:"%~dp0app.ico" ^
  /win32manifest:"%~dp0src\app.manifest" ^
  /r:"%OUT%\Microsoft.Web.WebView2.Core.dll" ^
  /r:"%OUT%\Microsoft.Web.WebView2.WinForms.dll" ^
  /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll ^
  /r:System.Web.Extensions.dll ^
  "%~dp0src\Program.cs" "%~dp0src\Update.cs"
if errorlevel 1 (
  echo [ERROR] compile failed.
  pause
  exit /b 1
)

echo [3/4] copy web assets...
if exist "%WWW%" rmdir /s /q "%WWW%"
mkdir "%WWW%"

copy /Y "%ROOT%\*.html" "%WWW%\" >nul
copy /Y "%ROOT%\*.css" "%WWW%\" >nul
copy /Y "%ROOT%\*.js" "%WWW%\" >nul
if exist "%WWW%\build-*.js" del /q "%WWW%\build-*.js"
if exist "%WWW%\check-site.js" del /q "%WWW%\check-site.js"
if exist "%WWW%\sw.js" del /q "%WWW%\sw.js"
copy /Y "%ROOT%\*.webmanifest" "%WWW%\" >nul
copy /Y "%ROOT%\favicon.ico" "%WWW%\" >nul
copy /Y "%ROOT%\favicon.svg" "%WWW%\" >nul
if exist "%WWW%\preview-*.html" del /q "%WWW%\preview-*.html"

xcopy "%ROOT%\data" "%WWW%\data\" /E /I /Y /Q >nul
xcopy "%ROOT%\icons" "%WWW%\icons\" /E /I /Y /Q >nul

echo [4/4] done.
echo.
echo   App folder : %OUT%
echo   Executable : %OUT%\RuZhCards.exe
echo.
pause
