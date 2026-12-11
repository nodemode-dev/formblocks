@echo off
setlocal
cd /d "%~dp0.."
set "FAIL=0"
if not defined FORMBLOCKS_PORT set "FORMBLOCKS_PORT=8410"
where node >nul 2>nul && ( echo   ok     node ) || ( echo   FAIL   node, Node 22.12 or newer is required & set "FAIL=1" )
where npm >nul 2>nul && ( echo   ok     npm ) || ( echo   FAIL   npm & set "FAIL=1" )
where py >nul 2>nul && ( echo   ok     python launcher ) || ( where python >nul 2>nul && ( echo   ok     python ) || ( echo   FAIL   Python 3.12 or newer is required & set "FAIL=1" ) )
if exist backend\venv\Scripts\activate.bat ( echo   ok     engine venv ) else ( echo   warn   engine venv, run formblocks.bat install )
if exist frontend\node_modules ( echo   ok     frontend node_modules ) else ( echo   warn   frontend deps, run formblocks.bat install )
where cargo >nul 2>nul && ( echo   ok     rust for desktop builds ) || ( echo   warn   rust, desktop builds need https://rustup.rs )
if exist frontend\node_modules\.bin\tauri.cmd ( echo   ok     tauri command line ) else ( echo   warn   tauri command line, desktop builds need formblocks.bat install-desktop )
if exist backend\venv\Scripts\python.exe ( backend\venv\Scripts\python.exe -c "import PyInstaller" >nul 2>nul && ( echo   ok     pyinstaller in the engine venv ) || ( echo   warn   pyinstaller, freezing the engine for a desktop build needs formblocks.bat install-desktop ) )
if exist src-tauri\icons\icon.ico ( echo   ok     desktop icons ) else ( echo   warn   desktop icons, src-tauri\icons has no icon.ico )
for %%p in (5410 5411 %FORMBLOCKS_PORT%) do (
  netstat -an | findstr /r /c:"127.0.0.1:%%p .*LISTENING" >nul && ( echo   warn   port %%p already in use ) || ( echo   ok     port %%p free )
)
if "%FAIL%"=="0" ( echo [formblocks] ready ) else ( echo [formblocks] fix the FAIL lines above )
exit /b %FAIL%
