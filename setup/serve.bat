@echo off
setlocal
cd /d "%~dp0.."
if not exist frontend\dist\index.html ( call setup\build_frontend.bat || exit /b 1 )
set "FORMBLOCKS_DIST=%cd%\frontend\dist"
cd backend
if not exist venv\Scripts\activate.bat ( echo [formblocks] engine venv missing, run formblocks.bat install & exit /b 1 )
call venv\Scripts\activate.bat
if not defined FORMBLOCKS_PORT set "FORMBLOCKS_PORT=8410"
netstat -an | findstr /r /c:"127\.0\.0\.1:%FORMBLOCKS_PORT% .*LISTENING" >nul && ( echo [formblocks] error: port %FORMBLOCKS_PORT% on 127.0.0.1 is taken, perhaps by another FormBlocks; stop it, or set FORMBLOCKS_PORT to a free port & exit /b 1 )
for /f %%i in ('python -c "import secrets; print(secrets.token_hex(24))"') do set "FORMBLOCKS_WINDOW_CLAIM=%%i"
echo [formblocks] open the window at http://127.0.0.1:%FORMBLOCKS_PORT%/#claim=%FORMBLOCKS_WINDOW_CLAIM% (once; it keeps its key on reload)
python -m uvicorn app.main:app --host 127.0.0.1 --port %FORMBLOCKS_PORT%
exit /b %ERRORLEVEL%
