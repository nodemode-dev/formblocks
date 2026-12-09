@echo off
setlocal
cd /d "%~dp0.."
if not defined FORMBLOCKS_PORT set "FORMBLOCKS_PORT=8330"
for /f %%i in ('powershell -NoProfile -Command "[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')"') do set "FORMBLOCKS_WINDOW_CLAIM=%%i"
start "FormBlocks engine" cmd /k "cd /d %cd% && setup\boot_backend.bat"
set "CLAIM_SHOWN=%FORMBLOCKS_WINDOW_CLAIM%"
set "FORMBLOCKS_WINDOW_CLAIM="
start "FormBlocks frontend" cmd /k "cd /d %cd% && setup\boot_frontend.bat"
echo [formblocks] open the window at http://localhost:5330/#claim=%CLAIM_SHOWN% (once; it keeps its key on reload) and engine http://127.0.0.1:%FORMBLOCKS_PORT%
exit /b 0
