#!/usr/bin/env bash
set -euo pipefail
cd "${1:-$(dirname "$(realpath "$0")")/..}"
PROJECT_DIR=$(pwd -P)
[[ $EUID != 0 ]] || { echo 'Run as your normal Raspberry Pi user, not root'; exit 1; }
[[ $PROJECT_DIR != *'"'* && $PROJECT_DIR != *'%'* && $PROJECT_DIR != *'\'* ]] || { echo 'Use a simple project folder name'; exit 1; }
sudo apt update
sudo apt install -y python3-venv python3-pip mpv ffmpeg alsa-utils pipewire pipewire-pulse wireplumber pulseaudio-utils libspa-0.2-modules libportaudio2 portaudio19-dev
python3 -c 'import sys; assert sys.version_info >= (3,11), "Python 3.11+ required"'
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r requirements.txt
if [[ ! -f .env ]]; then
  cp .env.example .env
  chmod 600 .env
  .venv/bin/python -c 'import secrets,pathlib; p=pathlib.Path(".env"); p.write_text(p.read_text().replace("replace-with-a-long-random-secret",secrets.token_urlsafe(48)))'
fi
chmod 600 .env
systemctl --user enable --now pipewire.socket pipewire-pulse.socket wireplumber.service
# Select the physical HAT by its ALSA card name, not by unstable numeric indices.
SOURCE=$(pactl list short sources | awk '$2 ~ /^alsa_input/ && tolower($2) ~ /seeed|respeaker/ {print $2; exit}')
SINK=$(pactl list short sinks | awk '$2 ~ /^alsa_output/ && tolower($2) ~ /seeed|respeaker/ {print $2; exit}')
SOURCE=${PINGO_HAT_SOURCE:-$SOURCE}
SINK=${PINGO_HAT_SINK:-$SINK}
if [[ -z $SOURCE || -z $SINK ]]; then
  echo 'HAT not visible to PipeWire. Install the correct Seeed driver and select its audio profile first.'
  pactl list short sources; pactl list short sinks; exit 1
fi
[[ $SOURCE =~ ^[a-zA-Z0-9_.:-]+$ && $SINK =~ ^[a-zA-Z0-9_.:-]+$ ]] || exit 1
mkdir -p "$HOME/.config/pipewire/pipewire.conf.d" "$HOME/.config/systemd/user"
sed -e "s/@HAT_SOURCE@/$SOURCE/g" -e "s/@HAT_SINK@/$SINK/g" deploy/pipewire/60-echo-cancel.conf > "$HOME/.config/pipewire/pipewire.conf.d/60-echo-cancel.conf"
for service in deploy/systemd/*.service; do
  sed "s|%h/spotify_ollama_pi|$PROJECT_DIR|g" "$service" > "$HOME/.config/systemd/user/$(basename "$service")"
done
systemctl --user daemon-reload
systemctl --user restart pipewire pipewire-pulse wireplumber
# The user audio graph may take several seconds to become available.
ready=false
for attempt in {1..20}; do
  if pactl list short sources | awk '$2 == "aec_source" {found=1} END {exit !found}' &&
     pactl list short sinks | awk '$2 == "aec_sink" {found=1} END {exit !found}'; then
    ready=true; break
  fi
  sleep 1
done
if [[ $ready != true ]]; then
  echo 'AEC nodes failed to start. Inspect: journalctl --user -u pipewire -n 80'
  exit 1
fi
.venv/bin/python manage.py migrate
pactl list short sources; pactl list short sinks
echo 'Edit .env, then run bash deploy/validate.sh before starting services.'
