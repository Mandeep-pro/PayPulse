@echo off
REM PayPulse Quick Start Script

cd /d "%~dp0"
set "PAYPULSE_PYTHON=python"
if exist ".venv\Scripts\python.exe" set "PAYPULSE_PYTHON=.venv\Scripts\python.exe"
if not exist ".venv\Scripts\python.exe" if exist ".venv-timesfm\Scripts\python.exe" set "PAYPULSE_PYTHON=.venv-timesfm\Scripts\python.exe"

echo ========================================
echo    PayPulse - Transaction Tracker
echo ========================================
echo.
echo Installing dependencies...
%PAYPULSE_PYTHON% -m pip install -r requirements.txt
if errorlevel 1 (
    echo Dependency installation failed.
    pause
    exit /b 1
)
echo.
echo Starting Flask Backend Server...
echo.
echo Backend will run on: http://localhost:5000
echo Open http://127.0.0.1:5000 in Brave to use PayPulse
echo.
%PAYPULSE_PYTHON% app.py
pause
