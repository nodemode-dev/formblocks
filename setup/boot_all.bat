@echo off
setlocal
cd /d "%~dp0.."
if not defined FORMBLOCKS_PORT set "FORMBLOCKS_PORT=8330"
start "FormBlocks engine" cmd /k "cd /d %cd% && setup\boot_backend.bat"
start "FormBlocks frontend" cmd /k "cd /d %cd% && setup\boot_frontend.bat"
echo [formblocks] frontend http://localhost:5330 and engine http://127.0.0.1:%FORMBLOCKS_PORT%
exit /b 0
