@echo off
setlocal
cd /d "%~dp0..\backend"
if not exist venv\Scripts\activate.bat ( echo [formblocks] engine venv missing, run formblocks.bat install & exit /b 1 )
call venv\Scripts\activate.bat
if not defined FORMBLOCKS_PORT set "FORMBLOCKS_PORT=8410"
netstat -an | findstr /r /c:"127\.0\.0\.1:%FORMBLOCKS_PORT% .*LISTENING" >nul && ( echo [formblocks] error: port %FORMBLOCKS_PORT% on 127.0.0.1 is taken, perhaps by another FormBlocks; stop it, or set FORMBLOCKS_PORT to a free port & exit /b 1 )
set "RELOAD="
if "%FORMBLOCKS_RELOAD%"=="1" set "RELOAD=--reload --reload-dir app"
if /i "%~1"=="--reload" set "RELOAD=--reload --reload-dir app"
python -m uvicorn app.main:app %RELOAD% --host 127.0.0.1 --port %FORMBLOCKS_PORT%
exit /b %ERRORLEVEL%
