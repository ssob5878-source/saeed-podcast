from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pathlib import Path
import tempfile, os, uuid, sys, re, torch
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Audar-TTS-V1"))
import soundfile as sf
from audar_tts import load_model, load_codec, synthesize

app = FastAPI(title="SAEED PODCAST Local Arabic Voice Engine")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://ssob5878-source.github.io",
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "http://127.0.0.1:7860",
        "http://localhost:7860",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


DEVICE = os.getenv("AUDAR_DEVICE", "cuda:0" if torch.cuda.is_available() else "cpu")
DTYPE = torch.bfloat16 if DEVICE.startswith("cuda") else torch.float32
print(f"Loading Audar-TTS-V1-Flash on {DEVICE}. First launch downloads model weights...")
model, tokenizer = load_model("audarai/Audar-TTS-V1-Flash", device=DEVICE, dtype=DTYPE)
codec = load_codec(device=DEVICE)
OUT = Path(__file__).resolve().parents[1] / "generated_audio"
OUT.mkdir(exist_ok=True)

def split_text(text, limit=200):
    """Short chunks: one synthesize() call is capped at about 30 s of audio."""
    chunks, current = [], ""
    for sentence in re.split(r"(?<=[.!?؟؛])\s+|\n+", text.strip()):
        for i, word in enumerate(sentence.split()):
            if current and len(current) + len(word) + 1 > limit:
                chunks.append(current)
                current = ""
            current = f"{current} {word}".strip()
        if len(current) > limit // 2:
            chunks.append(current)
            current = ""
    if current:
        chunks.append(current)
    return chunks

@app.get("/")
def home():
    return FileResponse(Path(__file__).resolve().parents[1] / "index.html", media_type="text/html")

@app.get("/health")
def health():
    return {"ok": True, "engine": "Audar-TTS-V1-Flash", "language": "Arabic + English"}

@app.post("/synthesize")
def make_audio(
    text: str = Form(...),
    reference_text: str = Form(...),
    reference_audio: UploadFile = File(...),
):
    if not text.strip():
        raise HTTPException(400, "النص فارغ")
    if not reference_text.strip():
        raise HTTPException(400, "اكتب نصًا مطابقًا لما قيل في عينة الصوت")
    suffix = Path(reference_audio.filename or "voice.wav").suffix or ".wav"
    ref_path = Path(tempfile.gettempdir()) / f"saeed_ref_{uuid.uuid4().hex}{suffix}"
    out_path = OUT / f"saeed_podcast_{uuid.uuid4().hex}.wav"
    try:
        ref_path.write_bytes(reference_audio.file.read())
        pause = np.zeros(int(24000 * 0.25), dtype=np.float32)
        parts = []
        for chunk in split_text(text):
            parts += [synthesize(model, tokenizer, codec, chunk,
                                 ref_wav=str(ref_path), ref_text=reference_text.strip()), pause]
        wav = np.concatenate(parts[:-1])
        sf.write(str(out_path), wav, 24000)
        return FileResponse(out_path, media_type="audio/wav", filename=out_path.name)
    except Exception as exc:
        raise HTTPException(500, f"فشل توليد الصوت: {exc}")
    finally:
        try:
            ref_path.unlink(missing_ok=True)
        except Exception:
            pass
