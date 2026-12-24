@echo off
setlocal EnableExtensions DisableDelayedExpansion
if not defined FORMBLOCKS_CALLER_DIR set "FORMBLOCKS_CALLER_DIR=%CD%"
cd /d "%~dp0"
set "CMD=%~1"
if /i "%CMD%"=="claude" goto :agent
if /i "%CMD%"=="codex" goto :agent
if /i "%CMD%"=="cursor" goto :agent
if /i "%CMD%"=="antigravity" goto :agent
if /i "%CMD%"=="grok" goto :agent
if /i "%CMD%"=="cli" goto :engine
if /i "%CMD%"=="mcp" goto :engine
if /i "%CMD%"=="--mcp" goto :engine
set "ARG=%~2"
if /i "%CMD% %ARG%"=="run mcp" goto :engine
if "%CMD%"=="" set "CMD=boot"
if /i "%CMD%"=="boot" ( call setup\boot_all.bat & goto :done )
if /i "%CMD%"=="dev" ( call setup\boot_all.bat & goto :done )
if /i "%CMD%"=="install" ( call setup\install_all.bat %2 %3 %4 %5 %6 %7 %8 %9 & goto :done )
if /i "%CMD%"=="install-desktop" ( call setup\install_desktop.bat & goto :done )
if /i "%CMD%"=="backend" ( call setup\boot_backend.bat & goto :done )
if /i "%CMD%"=="frontend" ( call setup\boot_frontend.bat & goto :done )
if /i "%CMD%"=="build" ( call setup\build_frontend.bat & goto :done )
if /i "%CMD%"=="serve" ( call setup\serve.bat & goto :done )
if /i "%CMD%"=="freeze" ( call setup\freeze_backend.bat & goto :done )
if /i "%CMD%"=="desktop" (
  if /i "%ARG%"=="build" ( call setup\desktop_build.bat %3 %4 %5 %6 %7 %8 %9 ) else ( call setup\desktop_dev.bat %3 %4 %5 %6 %7 %8 %9 )
  goto :done
)
if /i "%CMD%"=="ios" ( echo [formblocks] error: the iPhone and iPad app is put together on a Mac with Xcode: run ./formblocks ios there 1>&2 & exit /b 1 )
if /i "%CMD%"=="doctor" ( call setup\doctor.bat & goto :done )
if /i "%CMD%"=="agents" ( call setup\agents.bat %2 %3 %4 %5 %6 %7 %8 %9 & goto :done )
if /i "%CMD%"=="clean" ( call setup\clean.bat %ARG% & goto :done )
if /i "%CMD%"=="version" ( call :version & goto :done )
if /i "%CMD%"=="--version" ( call :version & goto :done )
if /i "%CMD%"=="help" ( call :usage & exit /b 0 )
echo [formblocks] unknown command: %CMD%
call :usage
exit /b 2
:done
exit /b %ERRORLEVEL%
:agent
if not exist backend\venv\Scripts\activate.bat ( echo [formblocks] error: engine venv missing, run formblocks.bat install 1>&2 & exit /b 1 )
call backend\venv\Scripts\activate.bat
python setup\agent_launch.py %*
exit /b %ERRORLEVEL%
:engine
cd /d backend
if not exist venv\Scripts\activate.bat ( echo [formblocks] engine venv missing, run formblocks.bat install 1>&2 & exit /b 1 )
call venv\Scripts\activate.bat
python formblocks_engine.py %*
exit /b %ERRORLEVEL%
:version
for /f "tokens=2 delims='" %%v in ('findstr /b /c:"export const VERSION" frontend\src\version.ts') do echo FormBlocks %%v
exit /b 0
:usage
echo formblocks.bat [command]
echo   boot ^| install [--lite] ^| install-desktop ^| backend ^| frontend ^| build ^| serve ^| freeze
echo   desktop dev ^| desktop build [--config file] ^| doctor ^| run mcp [--check] ^| cli [command] ^| agents sync^|check^|status^|install [--dry-run] ^| claude^|codex^|cursor^|antigravity^|grok [--print-config] ^| clean [--all] ^| version ^| help
exit /b 0
