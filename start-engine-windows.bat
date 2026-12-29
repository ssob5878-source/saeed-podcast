@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title SAEED PODCAST - Arabic Voice Engine
echo ==========================================
echo       SAEED PODCAST - LOCAL ENGINE
echo ==========================================
where py >nul 2>nul
if errorlevel 1 (
  echo ERROR: Python Launcher not found. Install Python 3.10 or 3.11 and enable PATH.
  pause
  exit /b 1
)
where git >nul 2>nul
if errorlevel 1 (
  echo ERROR: Git not found. Install Git for Windows first.
  pause
  exit /b 1
)
if not exist "Audar-TTS-V1\examples\requirements.txt" (
  if exist "Audar-TTS-V1" rmdir /s /q "Audar-TTS-V1"
  git clone https://github.com/AudarAI/Audar-TTS-V1.git
  if errorlevel 1 (
    echo ERROR: Could not download Audar-TTS-V1.
    pause
    exit /b 1
  )
)
if not exist ".venv\Scripts\python.exe" py -3.11 -m venv .venv
if not exist ".venv\Scripts\python.exe" py -m venv .venv
call ".venv\Scripts\activate.bat"
python -m pip install --upgrade pip
python -m pip install -r "Audar-TTS-V1\examples\requirements.txt"
python -m pip install -r "engine\requirements.txt"
if errorlevel 1 (
  echo ERROR: Dependency installation failed. Review the messages above.
  pause
  exit /b 1
)
if not defined AUDAR_DEVICE set AUDAR_DEVICE=cpu
echo.
echo Device: %AUDAR_DEVICE%
echo The first launch downloads model weights and can take time.
echo Keep this window open while using voice cloning.
echo Health check: http://127.0.0.1:7860/health
echo.
python -m uvicorn engine.server:app --host 127.0.0.1 --port 7860
echo.
echo The voice engine has stopped. Check any error shown above.
pause
