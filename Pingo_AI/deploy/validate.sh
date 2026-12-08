#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] || { echo 'Missing .env'; exit 1; }
.venv/bin/python -m compileall -q audio_runtime.py voice_assistant.py backend music
.venv/bin/python manage.py check
.venv/bin/python - <<'PY'
from dotenv import load_dotenv
load_dotenv()
import os
from audio_runtime import LiveAudio
assert os.getenv('PINGO_VOICE_MODE') == 'gemini_live', 'Set PINGO_VOICE_MODE=gemini_live'
assert os.getenv('GEMINI_API_KEY','') not in ('','replace-with-your-key'), 'Set your working Gemini API key'
assert os.getenv('DJANGO_SECRET_KEY','') not in ('','replace-with-a-long-random-secret'), 'Set Django secret'
LiveAudio()
print('Configuration and audio node checks passed; physical recording/playback still must be tested.')
PY
