@echo off
chcp 65001 >nul
set "SCRIPT=%~dp0memory_trainer.py"

where py >nul 2>&1
if %errorlevel%==0 (
  py -3 "%SCRIPT%"
  goto :end
)

if exist "%LOCALAPPDATA%\Programs\Python\Python313\python.exe" (
  "%LOCALAPPDATA%\Programs\Python\Python313\python.exe" "%SCRIPT%"
  goto :end
)

python "%SCRIPT%"

:end
if %errorlevel% neq 0 pause
