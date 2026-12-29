@echo off
setlocal
cd /d "%~dp0"
if not exist Audar-TTS-V1 (
  git clone https://github.com/AudarAI/Audar-TTS-V1.git
  if errorlevel 1 (
    echo Failed to download Audar-TTS-V1. Check Git and internet connection.
    pause
    exit /b 1
  )
)
if not exist .venv py -m venv .venv
call .venv\Scripts\activate
py -m pip install --upgrade pip
py -m pip install -r Audar-TTS-V1\examples\requirements.txt
py -m pip install fastapi "uvicorn[standard]" python-multipart
set PYTHONPATH=%CD%\Audar-TTS-V1;%PYTHONPATH%
if not defined AUDAR_DEVICE set AUDAR_DEVICE=cpu
echo.
echo Starting SAEED PODCAST local Arabic voice engine...
echo Open http://127.0.0.1:7860 on this computer.
echo Keep this window open while using voice cloning.
py -m uvicorn engine.server:app --host 0.0.0.0 --port 7860
pause
