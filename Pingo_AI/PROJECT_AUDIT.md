# Project cleanup and deployment audit

## Kept runtime files
- `manage.py`, `backend/`, `music/`, `voice_assistant.py`
- New `audio_runtime.py` for AEC input validation and recording
- Deployment configuration under `deploy/`

## Removed
- Bundled `venv/` (platform-specific, ~1.5 GB; rebuilt by install script)
- `__pycache__/` and `.pyc` files
- Temporary/test WAV and PNG files
- `cookies.txt`
- Development `db.sqlite3`
- Empty file `v`
- Unused experiments `voice_command.py` and `respeaker_record_play.py`
- Secret-bearing `.env`; replaced by `.env.example`

## AEC changes
- TTS and YouTube MPV use `pulse/aec_sink`
- All voice recordings use `parec` from `aec_source` when AEC is enabled
- Startup fails clearly if AEC nodes or required commands are missing
- Direct ALSA remains available only by setting `AEC_ENABLED=false`

## Security/deployment changes
- Django secret, debug mode and allowed hosts are environment-driven
- Added static root and basic response hardening
- Added user-level systemd services, install script, validation script and `.gitignore`
- Local hardware endpoints retain loopback/token authorization

## Limitation
Spotify Connect audio must also be routed through PipeWire `aec_sink` by the installed librespot/Raspotify configuration. The project cannot force the output backend of an external Spotify daemon through the Spotify Web API.
