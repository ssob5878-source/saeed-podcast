@echo off
setlocal
if not exist Audar-TTS-V1 (
  git clone https://github.com/AudarAI/Audar-TTS-V1.git
)
cd Audar-TTS-V1
py -m venv .venv
call .venv\Scripts\activate
py -m pip install --upgrade pip
py -m pip install -r examples\requirements.txt
py -m pip install fastapi "uvicorn[standard]" python-multipart
py -m uvicorn server:app --host 0.0.0.0 --port 7860
pause
