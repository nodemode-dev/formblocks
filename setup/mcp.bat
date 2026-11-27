@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0..\backend"
if not exist venv\Scripts\activate.bat ( echo [formblocks] engine venv missing, run formblocks.bat install 1>&2 & exit /b 1 )
call venv\Scripts\activate.bat
python formblocks_engine.py mcp %*
exit /b %ERRORLEVEL%
