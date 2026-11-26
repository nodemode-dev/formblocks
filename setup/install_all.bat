@echo off
setlocal
cd /d "%~dp0.."
if not "%~1"=="" if /i not "%~1"=="--lite" ( echo [formblocks] error: install takes no argument but --lite, not %~1 1>&2 & exit /b 1 )
echo [formblocks] installing the engine
call setup\install_backend.bat || exit /b 1
echo [formblocks] installing the window
call setup\install_frontend.bat || exit /b 1
echo [formblocks] done. Boot with formblocks.bat
exit /b 0
