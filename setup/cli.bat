@echo off
setlocal
cd /d "%~dp0..\backend"
if not exist venv\Scripts\activate.bat ( echo [formblocks] engine venv missing, run formblocks.bat install 1>&2 & exit /b 1 )
call venv\Scripts\activate.bat
if "%~1"=="" ( python formblocks_engine.py help ) else ( python formblocks_engine.py %* )
exit /b %ERRORLEVEL%
