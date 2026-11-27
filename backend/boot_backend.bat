@echo off
setlocal
cd /d "%~dp0"
if not exist venv\Scripts\activate.bat ( echo [formblocks] backend venv missing, run formblocks.bat install & exit /b 1 )
call venv\Scripts\activate.bat
if not defined FORMBLOCKS_HOST set "FORMBLOCKS_HOST=127.0.0.1"
if not defined FORMBLOCKS_PORT set "FORMBLOCKS_PORT=8330"
set "RELOAD="
if "%FORMBLOCKS_RELOAD%"=="1" set "RELOAD=--reload --reload-dir app"
if /i "%~1"=="--reload" set "RELOAD=--reload --reload-dir app"
uvicorn app.main:app %RELOAD% --host %FORMBLOCKS_HOST% --port %FORMBLOCKS_PORT%
