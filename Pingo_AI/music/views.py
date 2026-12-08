"""Django views for Raspberry Pi music playback and ReSpeaker audio control.

This module intentionally preserves the existing public view names so the
current URL configuration and voice assistant continue to work.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import platform
import re
import secrets
import signal
import socket
import stat
import subprocess
import threading
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import requests
import yt_dlp
from django.http import HttpRequest, HttpResponse, HttpResponseRedirect, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from dotenv import load_dotenv
from ytmusicapi import YTMusic

load_dotenv()
logger = logging.getLogger(__name__)

SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID", "").strip()
SPOTIFY_CLIENT_SECRET = os.getenv("SPOTIFY_CLIENT_SECRET", "").strip()
SPOTIFY_REDIRECT_URI = os.getenv("SPOTIFY_REDIRECT_URI", "").strip()
LOCAL_AUDIO_API_TOKEN = os.getenv("LOCAL_AUDIO_API_TOKEN", "").strip()

RESPEAKER_CARD = os.getenv("RESPEAKER_CARD", "seeed2micvoicec").strip()
RESPEAKER_VOLUME_NUMID = os.getenv("RESPEAKER_VOLUME_NUMID", "13").strip()
RESPEAKER_MAX_MIXER_VALUE = int(os.getenv("RESPEAKER_MAX_MIXER_VALUE", "127"))
DEFAULT_VOLUME = max(0, min(100, int(os.getenv("DEFAULT_VOLUME", "70"))))
MUSIC_VOLUME = max(0, min(100, int(os.getenv("MUSIC_VOLUME", "85"))))
AUDIO_DEVICE = os.getenv(
    "AUDIO_DEVICE",
    "pulse/aec_sink" if platform.system() == "Linux" and os.getenv("AEC_ENABLED", "true").lower() in {"true", "1", "yes", "on"} else "alsa/plughw:CARD=seeed2micvoicec,DEV=0",
).strip()
if platform.system() == "Linux" and os.getenv("AEC_ENABLED", "true").strip().lower() in {"true", "1", "yes", "on"}:
    AUDIO_DEVICE = "pulse/" + os.getenv("AEC_SINK", "aec_sink").strip()
if platform.system() == "Darwin" and (AUDIO_DEVICE.startswith(("alsa/", "pulse/")) or not AUDIO_DEVICE):
    AUDIO_DEVICE = "auto"

HTTP_CONNECT_TIMEOUT = float(os.getenv("HTTP_CONNECT_TIMEOUT", "5"))
HTTP_READ_TIMEOUT = float(os.getenv("HTTP_READ_TIMEOUT", "20"))
HTTP_TIMEOUT = (HTTP_CONNECT_TIMEOUT, HTTP_READ_TIMEOUT)

STATE_DIR = Path(os.getenv("VOICE_STATE_DIR", "/tmp/arcot_voice_assistant"))
STATE_DIR.mkdir(parents=True, exist_ok=True)
SPOTIFY_TOKEN_FILE = STATE_DIR / "spotify_tokens.json"
MUSIC_PID_FILE = STATE_DIR / "music.pid"
MUSIC_PAUSED_FILE = STATE_DIR / "music.paused"
MUSIC_IPC_FILE = STATE_DIR / "music.ipc"
MUSIC_LOG_FILE = STATE_DIR / "youtube_mpv.log"

_state_lock = threading.RLock()
_music_process = None
_last_song_url = None
_last_song_started = float("-inf")
_current_volume_level = DEFAULT_VOLUME
_last_nonzero_volume = DEFAULT_VOLUME
_spotify_tokens: dict[str, Any] = {}
yt_music = YTMusic()


def _json_error(message: str, status: int, *, details: str | None = None) -> JsonResponse:
    payload: dict[str, Any] = {"error": message}
    if details:
        payload["details"] = details
    return JsonResponse(payload, status=status)


def _parse_json(request: HttpRequest) -> tuple[dict[str, Any] | None, JsonResponse | None]:
    try:
        data = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, _json_error("Invalid JSON body", 400)
    if not isinstance(data, dict):
        return None, _json_error("JSON body must be an object", 400)
    return data, None


def _is_loopback_request(request: HttpRequest) -> bool:
    remote_addr = (request.META.get("REMOTE_ADDR") or "").strip()
    return remote_addr in {"127.0.0.1", "::1"}


def _authorize_local_api(request: HttpRequest) -> JsonResponse | None:
    """Restrict hardware-control endpoints to this Pi or an optional token."""
    if _is_loopback_request(request):
        return None
    if not LOCAL_AUDIO_API_TOKEN:
        return _json_error("Remote audio control is disabled", 403)
    supplied = request.headers.get("X-Local-Audio-Token", "")
    if not hmac.compare_digest(supplied, LOCAL_AUDIO_API_TOKEN):
        return _json_error("Invalid local audio API token", 403)
    return None


def _require_method(request: HttpRequest, method: str) -> JsonResponse | None:
    if request.method != method:
        response = _json_error(f"{method} only", 405)
        response["Allow"] = method
        return response
    return None


def _read_pid() -> int | None:
    pid = None
    try:
        pid = int(MUSIC_PID_FILE.read_text(encoding="utf-8").strip())
        if pid <= 1:
            raise ValueError("Invalid PID")
        if _music_process is not None and _music_process.pid == pid:
            if _music_process.poll() is not None:
                raise ProcessLookupError()
        os.kill(pid, 0)
        return pid
    except PermissionError:
        # The process may still exist; do not discard its tracking information.
        if pid is None:
            raise
        return pid
    except (ProcessLookupError, FileNotFoundError, ValueError):
        MUSIC_PID_FILE.unlink(missing_ok=True)
        return None


def _music_socket():
    path = Path(MUSIC_IPC_FILE.read_text().strip())
    if path.parent.resolve() != STATE_DIR.resolve() or not path.name.startswith("mpv-") or path.suffix != ".sock":
        raise OSError("Invalid MPV socket path")
    info = path.lstat()
    if not stat.S_ISSOCK(info.st_mode) or info.st_uid != os.getuid():
        raise OSError("MPV socket is not owned by this user")
    return path


def _remove_music_ipc():
    try:
        _music_socket().unlink(missing_ok=True)
    except OSError:
        pass
    MUSIC_IPC_FILE.unlink(missing_ok=True)


def _mpv_ipc(command, *, quitting=False):
    path = _music_socket()
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.settimeout(1.0)
        connection.connect(str(path))
        connection.sendall((json.dumps({"command": command, "request_id": 1}) + "\n").encode())
        with connection.makefile("rb") as stream:
            for line in stream:
                reply = json.loads(line)
                if reply.get("request_id") == 1:
                    if reply.get("error") != "success":
                        raise OSError("MPV rejected command")
                    return
        if not quitting:
            raise OSError("MPV disconnected")
        # Quit may close the connection before returning a reply. Caller checks exit.


def _mpv_pause(paused: bool):
    _mpv_ipc(["set_property", "pause", paused])


def _tracked_process_exited(pid):
    if _music_process is not None and _music_process.pid == pid:
        return _music_process.poll() is not None
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return True
    except PermissionError:
        return False
    return False


def _clear_music_state():
    global _music_process, _last_song_url
    MUSIC_PID_FILE.unlink(missing_ok=True)
    MUSIC_PAUSED_FILE.unlink(missing_ok=True)
    _remove_music_ipc()
    _music_process = None
    _last_song_url = None


def _terminate_music_process(timeout: float = 3.0) -> bool:
    """Quit through IPC first. Signal only a child launched by this worker."""
    with _state_lock:
        pid = _read_pid()
        if pid is None:
            _clear_music_state()
            return False
        try:
            _mpv_ipc(["quit"], quitting=True)
        except (OSError, ValueError) as exc:
            logger.warning("MPV IPC quit unavailable: %s", exc)
        else:
            deadline = time.monotonic() + timeout
            while time.monotonic() < deadline:
                if _tracked_process_exited(pid):
                    _clear_music_state()
                    return True
                time.sleep(0.05)
        if _tracked_process_exited(pid):
            _clear_music_state()
            return True
        child = _music_process
        if child is None or child.pid != pid:
            logger.warning("Refusing to signal unverified PID %s; inspect old MPV process manually", pid)
            return False
        try:
            child.terminate()
            try:
                child.wait(timeout=timeout)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait(timeout=timeout)
        except (OSError, subprocess.TimeoutExpired) as exc:
            logger.warning("Unable to stop owned MPV child: %s", exc)
            return False
        _clear_music_state()
        return True


def _write_music_pid(pid: int) -> None:
    MUSIC_PAUSED_FILE.unlink(missing_ok=True)
    temp_file = MUSIC_PID_FILE.with_suffix(".tmp")
    temp_file.write_text(str(pid), encoding="utf-8")
    os.replace(temp_file, MUSIC_PID_FILE)


def _set_music_paused(paused: bool) -> tuple[bool, str]:
    with _state_lock:
        pid = _read_pid()
        if pid is None:
            MUSIC_PAUSED_FILE.unlink(missing_ok=True)
            return False, "No active music process found"
        try:
            if MUSIC_IPC_FILE.exists():
                _mpv_pause(paused)
            else:
                raise OSError("MPV IPC is unavailable; restart the tracked player")
        except ProcessLookupError:
            MUSIC_PID_FILE.unlink(missing_ok=True)
            MUSIC_PAUSED_FILE.unlink(missing_ok=True)
            return False, "Music process is no longer running"
        except (OSError, ValueError) as exc:
            logger.warning("Unable to change music pause state for %s: %s", pid, exc)
            return False, str(exc)
        if paused:
            MUSIC_PAUSED_FILE.write_text("1", encoding="utf-8")
            return True, "Song paused"
        MUSIC_PAUSED_FILE.unlink(missing_ok=True)
        return True, "Song resumed"


def _music_is_paused() -> bool:
    return _read_pid() is not None and MUSIC_PAUSED_FILE.exists()


def _load_spotify_tokens() -> dict[str, Any]:
    global _spotify_tokens
    with _state_lock:
        if _spotify_tokens:
            return dict(_spotify_tokens)
        try:
            data = json.loads(SPOTIFY_TOKEN_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                _spotify_tokens = data
        except (OSError, json.JSONDecodeError):
            _spotify_tokens = {}
        return dict(_spotify_tokens)


def _save_spotify_tokens(data: dict[str, Any]) -> None:
    global _spotify_tokens
    allowed = {
        "access_token": data.get("access_token"),
        "refresh_token": data.get("refresh_token"),
        "expires_at": data.get("expires_at"),
        "token_type": data.get("token_type", "Bearer"),
        "scope": data.get("scope", ""),
    }
    with _state_lock:
        _spotify_tokens = allowed
        temp_file = SPOTIFY_TOKEN_FILE.with_suffix(".tmp")
        temp_file.write_text(json.dumps(allowed), encoding="utf-8")
        os.chmod(temp_file, 0o600)
        os.replace(temp_file, SPOTIFY_TOKEN_FILE)


def _spotify_configured() -> bool:
    return bool(SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET and SPOTIFY_REDIRECT_URI)


def _spotify_basic_auth() -> str:
    raw = f"{SPOTIFY_CLIENT_ID}:{SPOTIFY_CLIENT_SECRET}".encode("utf-8")
    return base64.b64encode(raw).decode("ascii")


def _refresh_spotify_access_token() -> str | None:
    tokens = _load_spotify_tokens()
    refresh_token = tokens.get("refresh_token")
    if not refresh_token or not _spotify_configured():
        return None
    try:
        response = requests.post(
            "https://accounts.spotify.com/api/token",
            headers={
                "Authorization": f"Basic {_spotify_basic_auth()}",
                "Content-Type": "application/x-www-form-urlencoded",
            },
            data={"grant_type": "refresh_token", "refresh_token": refresh_token},
            timeout=HTTP_TIMEOUT,
        )
        response.raise_for_status()
        data = response.json()
    except (requests.RequestException, ValueError) as exc:
        logger.warning("Spotify token refresh failed: %s", exc)
        return None

    data["refresh_token"] = data.get("refresh_token") or refresh_token
    data["expires_at"] = int(time.time()) + int(data.get("expires_in", 3600)) - 30
    _save_spotify_tokens(data)
    return data.get("access_token")


def _get_spotify_access_token() -> str | None:
    tokens = _load_spotify_tokens()
    token = tokens.get("access_token")
    expires_at = int(tokens.get("expires_at") or 0)
    if token and expires_at > int(time.time()):
        return str(token)
    return _refresh_spotify_access_token()


def _spotify_request(method: str, url: str, **kwargs: Any) -> requests.Response | None:
    token = _get_spotify_access_token()
    if not token:
        return None
    headers = dict(kwargs.pop("headers", {}))
    headers["Authorization"] = f"Bearer {token}"
    try:
        response = requests.request(method, url, headers=headers, timeout=HTTP_TIMEOUT, **kwargs)
        if response.status_code == 401 and _refresh_spotify_access_token():
            headers["Authorization"] = f"Bearer {_get_spotify_access_token()}"
            response = requests.request(method, url, headers=headers, timeout=HTTP_TIMEOUT, **kwargs)
        return response
    except requests.RequestException as exc:
        logger.warning("Spotify request failed: %s", exc)
        return None


def _read_actual_volume() -> tuple[bool, int | str]:
    """Read the same hardware endpoint used by set_respeaker_volume."""
    global _current_volume_level, _last_nonzero_volume
    with _state_lock:
        try:
            system = platform.system()
            pulse = (system == "Linux" and os.getenv("PINGO_AUDIO_BACKEND", "pulse") == "pulse"
                     and os.getenv("AEC_ENABLED", "true").lower() in {"true", "1", "yes", "on"})
            if system == "Darwin":
                command = ["osascript", "-e", "output volume of (get volume settings)"]
            elif pulse:
                command = ["pactl", "get-sink-volume", os.getenv("AEC_SINK", "aec_sink")]
            else:
                command = ["amixer", "-c", RESPEAKER_CARD, "cget", f"numid={RESPEAKER_VOLUME_NUMID}"]
            result = subprocess.run(command, capture_output=True, text=True, timeout=5, check=False)
            if result.returncode:
                return False, result.stderr.strip() or "Could not read speaker volume"
            if system == "Darwin":
                level = int(result.stdout.strip())
            elif pulse:
                values = re.findall(r"(\d+)\s*%", result.stdout)
                if not values:
                    return False, "No PipeWire volume values found"
                level = max(map(int, values))
            else:
                match = re.search(r"^\s*:\s*values=([0-9, ]+)\s*$", result.stdout, re.MULTILINE)
                if not match or RESPEAKER_MAX_MIXER_VALUE <= 0:
                    return False, "Could not read ReSpeaker mixer values"
                raw = max(int(value.strip()) for value in match.group(1).split(","))
                level = round(raw * 100 / RESPEAKER_MAX_MIXER_VALUE)
            if not 0 <= level <= 100:
                return False, "Speaker volume outside supported 0–100% range; adjust it manually first"
        except (OSError, subprocess.TimeoutExpired, ValueError) as exc:
            return False, str(exc)
        _current_volume_level = level
        if level > 0:
            _last_nonzero_volume = level
        return True, level


def set_respeaker_volume(volume_percent: int) -> tuple[bool, int | str]:
    global _current_volume_level, _last_nonzero_volume
    try:
        volume = max(0, min(100, int(volume_percent)))
    except (TypeError, ValueError):
        return False, "Volume must be a number"

    mixer_value = round(volume * RESPEAKER_MAX_MIXER_VALUE / 100)
    if platform.system() == "Darwin":
        try:
            result = subprocess.run(["osascript", "-e", f"set volume output volume {volume}"],
                                    capture_output=True, text=True, timeout=5, check=False)
        except (OSError, subprocess.TimeoutExpired) as exc:
            return False, str(exc)
        if result.returncode != 0:
            return False, result.stderr.strip() or "macOS volume control failed"
        with _state_lock:
            _current_volume_level = volume
            if volume > 0:
                _last_nonzero_volume = volume
        return True, volume
    if platform.system() == "Linux" and os.getenv("PINGO_AUDIO_BACKEND", "pulse") == "pulse" and os.getenv("AEC_ENABLED", "true").lower() in {"true", "1", "yes", "on"}:
        # Control the shared virtual sink, not a board-revision-specific mixer ID.
        sink = os.getenv("AEC_SINK", "aec_sink")
        try:
            result = subprocess.run(["pactl", "set-sink-volume", sink, f"{volume}%"],
                                    capture_output=True, text=True, timeout=5, check=False)
        except (OSError, subprocess.TimeoutExpired) as exc:
            return False, str(exc)
        if result.returncode:
            return False, result.stderr.strip() or "PipeWire volume control failed"
        with _state_lock:
            _current_volume_level = volume
            if volume > 0:
                _last_nonzero_volume = volume
        return True, volume
    try:
        result = subprocess.run(
            [
                "amixer",
                "-c",
                RESPEAKER_CARD,
                "cset",
                f"numid={RESPEAKER_VOLUME_NUMID}",
                f"{mixer_value},{mixer_value}",
            ],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except FileNotFoundError:
        return False, "amixer is not installed"
    except subprocess.TimeoutExpired:
        return False, "amixer command timed out"
    except OSError as exc:
        return False, str(exc)

    if result.returncode != 0:
        return False, result.stderr.strip() or result.stdout.strip() or "Unknown amixer error"

    with _state_lock:
        _current_volume_level = volume
        if volume > 0:
            _last_nonzero_volume = volume
    return True, mixer_value


def home(request: HttpRequest) -> JsonResponse:
    return JsonResponse(
        {
            "message": "Raspberry Pi music and audio service running",
            "spotify_configured": _spotify_configured(),
            "music_playing": _read_pid() is not None,
            "music_paused": _music_is_paused(),
            "volume": _current_volume_level,
        }
    )


def spotify_login(request: HttpRequest) -> HttpResponse:
    if not _spotify_configured():
        return _json_error("Spotify environment variables are incomplete", 503)
    state = secrets.token_urlsafe(32)
    request.session["spotify_oauth_state"] = hashlib.sha256(state.encode()).hexdigest()
    query = urlencode(
        {
            "client_id": SPOTIFY_CLIENT_ID,
            "response_type": "code",
            "redirect_uri": SPOTIFY_REDIRECT_URI,
            "scope": "user-read-playback-state user-modify-playback-state streaming user-read-email user-read-private",
            "state": state,
        }
    )
    return HttpResponseRedirect(f"https://accounts.spotify.com/authorize?{query}")


def spotify_callback(request: HttpRequest) -> JsonResponse:
    if not _spotify_configured():
        return _json_error("Spotify environment variables are incomplete", 503)
    if request.GET.get("error"):
        return _json_error("Spotify authorization was denied", 400, details=request.GET.get("error"))

    code = (request.GET.get("code") or "").strip()
    state = (request.GET.get("state") or "").strip()
    expected_state_hash = request.session.pop("spotify_oauth_state", "")
    if not code:
        return _json_error("Spotify code missing", 400)
    if not state or not expected_state_hash or not hmac.compare_digest(
        hashlib.sha256(state.encode()).hexdigest(), expected_state_hash
    ):
        return _json_error("Invalid Spotify OAuth state", 400)

    try:
        response = requests.post(
            "https://accounts.spotify.com/api/token",
            headers={
                "Authorization": f"Basic {_spotify_basic_auth()}",
                "Content-Type": "application/x-www-form-urlencoded",
            },
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": SPOTIFY_REDIRECT_URI,
            },
            timeout=HTTP_TIMEOUT,
        )
        data = response.json()
    except requests.RequestException as exc:
        return _json_error("Spotify token request failed", 502, details=str(exc))
    except ValueError:
        return _json_error("Spotify returned invalid JSON", 502)

    if response.status_code != 200 or not data.get("access_token"):
        return JsonResponse({"error": "Spotify login failed", "spotify": data}, status=400)
    data["expires_at"] = int(time.time()) + int(data.get("expires_in", 3600)) - 30
    _save_spotify_tokens(data)
    return JsonResponse({"message": "Spotify login successful"})


def extract_song_name(command: str) -> str:
    text = command.lower().strip()
    patterns = [
        r"\bon youtube\b",
        r"\byoutube\b",
        r"\bplease\b",
        r"\bcan you\b",
        r"\bcould you\b",
        r"\bi want to listen(?: to)?\b",
        r"\blisten(?: to)?\b",
        r"\bplay\b",
        r"\bstart\b",
        r"\bsongs?\b",
        r"\bmusic\b",
    ]
    import re

    for pattern in patterns:
        text = re.sub(pattern, " ", text)
    return " ".join(text.split())


def search_spotify_song(song_name: str) -> dict[str, str] | None:
    response = _spotify_request(
        "GET",
        "https://api.spotify.com/v1/search",
        params={"q": song_name, "type": "track", "limit": 1},
    )
    if response is None or response.status_code != 200:
        return None
    try:
        items = response.json().get("tracks", {}).get("items", [])
        if not items:
            return None
        track = items[0]
        artists = track.get("artists") or []
        images = (track.get("album") or {}).get("images") or []
        return {
            "name": track.get("name", ""),
            "artist": artists[0].get("name", "") if artists else "",
            "uri": track.get("uri", ""),
            "image": images[0].get("url", "") if images else "",
        }
    except (AttributeError, IndexError, ValueError):
        return None


def get_active_device_id() -> str | None:
    response = _spotify_request("GET", "https://api.spotify.com/v1/me/player/devices")
    if response is None or response.status_code != 200:
        return None
    try:
        devices = response.json().get("devices", [])
    except ValueError:
        return None
    for device in devices:
        if device.get("is_active"):
            return device.get("id")
    for device in devices:
        if "raspotify" in str(device.get("name", "")).lower():
            return device.get("id")
    return None


def play_spotify_track(track_uri: str) -> tuple[int, str]:
    device_id = get_active_device_id()
    if not device_id:
        return 404, "No active Spotify device found"
    response = _spotify_request(
        "PUT",
        f"https://api.spotify.com/v1/me/player/play?device_id={device_id}",
        headers={"Content-Type": "application/json"},
        json={"uris": [track_uri], "position_ms": 0},
    )
    if response is None:
        return 502, "Spotify request failed"
    return response.status_code, response.text


def search_songs(song: str) -> list[dict[str, Any]]:
    try:
        results = yt_music.search(song, filter="songs", limit=5)
    except Exception as exc:
        logger.warning("YouTube Music search failed: %s", exc)
        return []
    songs: list[dict[str, Any]] = []
    for item in results:
        if item.get("videoId"):
            songs.append(
                {
                    "title": item.get("title") or "Unknown title",
                    "videoId": item["videoId"],
                    "artists": item.get("artists", []),
                }
            )
    return songs


def get_audio_url(video_id: str) -> str | None:
    """Return a temporary direct audio URL for compatibility with older callers."""
    youtube_url = f"https://www.youtube.com/watch?v={video_id}"
    options = {"format": "bestaudio/best", "quiet": True, "noplaylist": True}
    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            info = ydl.extract_info(youtube_url, download=False)
        return info.get("url") if isinstance(info, dict) else None
    except Exception as exc:
        logger.warning("yt-dlp extraction failed: %s", exc)
        return None


@csrf_exempt
def youtube_play_song(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    data, error = _parse_json(request)
    if error:
        return error
    command = str(data.get("command", "")).strip()
    song = extract_song_name(command)
    if not song:
        return _json_error("Song name empty", 400)

    songs = search_songs(song)
    if not songs:
        return _json_error("Song not found", 404)
    video_id = songs[0]["videoId"]
    youtube_url = f"https://www.youtube.com/watch?v={video_id}"

    global _music_process, _last_song_url, _last_song_started
    with _state_lock:
        if _read_pid() is not None:
            if _last_song_url == youtube_url and time.monotonic() - _last_song_started < 8:
                return JsonResponse({"message": "Same song already requested", "title": songs[0]["title"], "duplicate": True})
            if not _terminate_music_process():
                return _json_error("Previous music could not be stopped; new playback not started", 409)
        else:
            _clear_music_state()
        ipc_path = STATE_DIR / ("mpv-" + secrets.token_hex(8) + ".sock")
        try:
            log_handle = MUSIC_LOG_FILE.open("a", buffering=1, encoding="utf-8")
            process = subprocess.Popen(
                [
                    "mpv",
                    "--no-video",
                    "--really-quiet",
                    f"--volume={MUSIC_VOLUME}",
                    f"--input-ipc-server={ipc_path}",
                    "--ytdl=yes",
                    "--ytdl-format=bestaudio/best",
                    f"--audio-device={AUDIO_DEVICE}",
                    youtube_url,
                ],
                stdin=subprocess.DEVNULL,
                stdout=log_handle,
                stderr=log_handle,
                start_new_session=True,
                close_fds=True,
            )
        except FileNotFoundError:
            return _json_error("mpv is not installed", 500)
        except OSError as exc:
            return _json_error("Could not start music player", 500, details=str(exc))
        finally:
            try:
                log_handle.close()
            except (NameError, OSError):
                pass

        _music_process = process
        _last_song_url = youtube_url
        _last_song_started = time.monotonic()
        _write_music_pid(process.pid)
        MUSIC_IPC_FILE.write_text(str(ipc_path), encoding="utf-8")
        return JsonResponse(
            {
                "message": "Playing YouTube song now",
                "title": songs[0]["title"],
                "video_url": youtube_url,
                "mpv_pid": process.pid,
            }
        )


@csrf_exempt
def play_song(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    data, error = _parse_json(request)
    if error:
        return error
    command = str(data.get("command", "")).strip()
    if not command:
        return _json_error("Voice command empty", 400)
    if not _get_spotify_access_token():
        return _json_error("Spotify is not logged in. Open /spotify/login/ first.", 401)

    song_name = extract_song_name(command)
    track = search_spotify_song(song_name)
    if not track:
        return JsonResponse({"error": "Song not found", "song_searched": song_name}, status=404)
    status_code, spotify_response = play_spotify_track(track["uri"])
    if status_code not in {200, 204}:
        return JsonResponse(
            {
                "error": "Could not play song",
                "spotify_status": status_code,
                "spotify_response": spotify_response[:1000],
                "track": track,
            },
            status=400,
        )
    return JsonResponse({"message": "Playing song", "song_detected": song_name, "track": track})


@csrf_exempt
def stop_song(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    with _state_lock:
        stopped = _terminate_music_process()
        if not stopped and _read_pid() is not None:
            return _json_error("Unable to stop tracked music process", 500)
        return JsonResponse({"message": "Song stopped successfully" if stopped else "No local song is playing", "music_was_running": stopped})


@csrf_exempt
def pause_song(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    success, message = _set_music_paused(True)
    return JsonResponse({"message": message, "paused": success}, status=200 if success else 409)


@csrf_exempt
def resume_song(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    success, message = _set_music_paused(False)
    return JsonResponse({"message": message, "paused": False}, status=200 if success else 409)


@csrf_exempt
def volume_up(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    with _state_lock:
        success, level = _read_actual_volume()
        if not success:
            return _json_error("Could not read current speaker volume", 500, details=str(level))
        return _set_volume_response(min(100, level + 10), "increased")


@csrf_exempt
def volume_down(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    with _state_lock:
        success, level = _read_actual_volume()
        if not success:
            return _json_error("Could not read current speaker volume", 500, details=str(level))
        return _set_volume_response(max(0, level - 10), "decreased")


def _set_volume_response(volume: int, verb: str = "set") -> JsonResponse:
    with _state_lock:
        success, result = set_respeaker_volume(volume)
        if not success:
            return _json_error(f"Could not {verb} volume", 500, details=str(result))
        return JsonResponse(
            {
                "message": f"Volume {verb} to {_current_volume_level}%",
                "volume": _current_volume_level,
                "mixer_value": result,
            }
        )


@csrf_exempt
def set_volume_api(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    data, error = _parse_json(request)
    if error:
        return error
    try:
        volume = int(data.get("volume"))
    except (TypeError, ValueError):
        return _json_error("Provide a valid volume from 0 to 100", 400)
    if not 0 <= volume <= 100:
        return _json_error("Volume must be between 0 and 100", 400)
    return _set_volume_response(volume)


@csrf_exempt
def mute(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    with _state_lock:
        success, level = _read_actual_volume()
        if not success:
            return _json_error("Could not read current speaker volume", 500, details=str(level))
        response = _set_volume_response(0, "muted")
    if response.status_code == 200:
        payload = json.loads(response.content)
        payload["muted"] = True
        return JsonResponse(payload)
    return response


@csrf_exempt
def unmute(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "POST"):
        return error
    if error := _authorize_local_api(request):
        return error
    with _state_lock:
        restored = _last_nonzero_volume or DEFAULT_VOLUME
        response = _set_volume_response(restored, "restored")
    if response.status_code == 200:
        payload = json.loads(response.content)
        payload["muted"] = False
        return JsonResponse(payload)
    return response


@csrf_exempt
def current_volume(request: HttpRequest) -> JsonResponse:
    if error := _require_method(request, "GET"):
        return error
    if error := _authorize_local_api(request):
        return error
    with _state_lock:
        success, level = _read_actual_volume()
        if not success:
            return _json_error("Could not read current speaker volume", 500, details=str(level))
    return JsonResponse(
        {
            "volume": level,
            "muted": level == 0,
            "music_playing": _read_pid() is not None,
            "music_paused": _music_is_paused(),
        }
    )
