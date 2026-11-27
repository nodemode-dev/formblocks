@echo off
setlocal
cd /d "%~dp0.."
if not exist backend\venv\Scripts\activate.bat ( echo [formblocks] error: engine venv missing, run formblocks.bat install 1>&2 & exit /b 1 )
call backend\venv\Scripts\activate.bat
python setup\agent_launch.py antigravity %*
exit /b %ERRORLEVEL%
