@echo off
setlocal
cd /d "%~dp0..\frontend"
if not exist node_modules ( echo [formblocks] window packages missing, run formblocks.bat install & exit /b 1 )
if not defined FORMBLOCKS_BACKEND_PORT if defined FORMBLOCKS_PORT set "FORMBLOCKS_BACKEND_PORT=%FORMBLOCKS_PORT%"
call npm run dev
exit /b %ERRORLEVEL%
