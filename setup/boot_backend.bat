@echo off
setlocal
cd /d "%~dp0..\backend"
if not exist venv\Scripts\activate.bat ( echo [formblocks] engine venv missing, run formblocks.bat install & exit /b 1 )
call venv\Scripts\activate.bat
if not defined FORMBLOCKS_PORT set "FORMBLOCKS_PORT=8330"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port %FORMBLOCKS_PORT%
exit /b %ERRORLEVEL%
