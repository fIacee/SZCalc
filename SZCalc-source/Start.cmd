@echo off
cd /d "%~dp0"
if not exist "runtime\python.exe" (
  echo Download and extract SZCalc-Windows-x64.zip from Releases.
  echo For developers only: run python server.py from this folder.
  pause
  exit /b 1
)
"runtime\python.exe" -I -B -X utf8 server.py %*
if errorlevel 1 pause
