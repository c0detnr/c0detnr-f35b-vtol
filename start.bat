@echo off
setlocal
cd /d "%~dp0"
set PORT=%1
if "%PORT%"=="" set PORT=8000
set PY=py -3
where py >nul 2>nul || set PY=python
%PY% server.py --port "%PORT%" --open
if errorlevel 1 pause
