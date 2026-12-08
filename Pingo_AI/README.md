# Pingo AI — Raspberry Pi + ReSpeaker 2-Mics HAT

Native Gemini Live audio-to-audio, existing Django music controls, and optional legacy mode. Python 3.11+; Raspberry Pi OS with PipeWire (64-bit recommended). No fixed four-second recording in Live mode.

## 1. Verify hardware before installing
Use the guide for your exact board revision. Do not install both drivers or downgrade the kernel blindly.
- V1: https://wiki.seeedstudio.com/ReSpeaker_2_Mics_Pi_HAT_Raspberry/
- V2: https://wiki.seeedstudio.com/respeaker_2_mics_pi_hat_raspberry_v2/

Run `arecord -l`, `aplay -l` and `amixer -c seeed2micvoicec controls`. Confirm the HAT is visible for capture and playback. The Live Linux AEC configuration uses the shared PipeWire sink for volume commands, avoiding revision-specific mixer IDs. The legacy direct ALSA fallback still uses numid 13 and max 127; verify those values before using that fallback.

## 2. Install as the normal Pi user (not root)
```bash
cd ~
unzip Pingo_AI_Raspberry_Pi.zip
cd Pingo_AI-main
bash deploy/install.sh
nano .env
```
Copy your working Mac Gemini API key and exact model into `.env`, and any existing Spotify credentials if used. The model placeholder/default is inherited from your source, not independently verified. For an existing `.env`, ensure `PINGO_VOICE_MODE=gemini_live`, `PINGO_AUDIO_BACKEND=pulse`, `AEC_ENABLED=true`, `AUDIO_DEVICE=pulse/aec_sink`, `PINGO_FULL_DUPLEX=true`, and a strong `DJANGO_SECRET_KEY` are set. Do not share the key. The installer does not overwrite an existing `.env`.

The installer identifies the physical HAT PipeWire nodes and binds the AEC capture/playback to them. If detection fails, inspect `pactl list short sources` and `pactl list short sinks`, then rerun with `PINGO_HAT_SOURCE=actual_source PINGO_HAT_SINK=actual_sink bash deploy/install.sh`. Use physical HAT nodes, not virtual nodes or monitors.

## 3. Test before enabling startup
```bash
bash deploy/validate.sh
pactl list short sources
pactl list short sinks
# Record five seconds, then replay through the same AEC path.
timeout -s INT 5 parec --device=aec_source --file-format=wav --rate=16000 --channels=1 /tmp/pingo-test.wav
paplay --device=aec_sink /tmp/pingo-test.wav
```
Start with a low speaker volume. Confirm sound, then test the assistant in two terminals:
```bash
cd ~/Pingo_AI-main
.venv/bin/python manage.py runserver 127.0.0.1:8000
```
```bash
cd ~/Pingo_AI-main
.venv/bin/python voice_assistant.py
```
Test English/Telugu/Hindi questions, YouTube play/pause/resume/stop, volume, mute/unmute, interruption during a spoken answer, interruption during music, and recovery after network loss. Spotify requires its original account setup and compatible playback device; its remote playback is not guaranteed to be routed through the local AEC sink. If the assistant hears itself, temporarily use `PINGO_FULL_DUPLEX=false` and fix echo cancellation before enabling interruption again. Do not bypass AEC for local music. No live service or hardware testing was possible in the packaging environment.

## 4. Automatic start
Stop the manual processes first (Ctrl+C in both terminals).
```bash
systemctl --user enable --now arcot-django.service arcot-voice.service
journalctl --user -u arcot-voice.service -f
```
For headless boot, optionally run `sudo loginctl enable-linger "$USER"` and confirm the audio device is accessible to the user after reboot. Do not run the assistant as root.

The original cookie file is excluded from the package; the application does not reference it. Keep private credentials outside version control. If YouTube requires authentication, configure your own authorized yt-dlp credentials locally.
