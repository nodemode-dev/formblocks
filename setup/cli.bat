@echo off
setlocal EnableExtensions DisableDelayedExpansion
if not defined FORMBLOCKS_CALLER_DIR set "FORMBLOCKS_CALLER_DIR=%CD%"
cd /d "%~dp0..\backend"
if not exist venv\Scripts\activate.bat ( echo [formblocks] engine venv missing, run formblocks.bat install 1>&2 & exit /b 1 )
call venv\Scripts\activate.bat
if [%1]==[] goto :help
python formblocks_engine.py %*
exit /b %ERRORLEVEL%
:help
python formblocks_engine.py help
exit /b %ERRORLEVEL%
