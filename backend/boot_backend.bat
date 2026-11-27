@echo off
setlocal
cd /d "%~dp0"
if not exist venv\Scripts\activate.bat ( echo [formblocks] backend venv missing, run formblocks.bat install & exit /b 1 )
call venv\Scripts\activate.bat
if not defined FORMBLOCKS_HOST set "FORMBLOCKS_HOST=127.0.0.1"
if not defined FORMBLOCKS_PORT set "FORMBLOCKS_PORT=8330"
uvicorn app.main:app --reload --reload-dir app --host %FORMBLOCKS_HOST% --port %FORMBLOCKS_PORT%
