"""PipeWire/WebRTC AEC audio helpers.

All speaker playback must use ``pulse/aec_sink`` and every recognition
recording must come from ``aec_source``. Direct ALSA is available only when
AEC_ENABLED=false for diagnostics/fallback deployments.
"""
from __future__ import annotations

import asyncio
import os
import platform
import wave
import shutil
import subprocess
from pathlib import Path

AEC_ENABLED = platform.system() == "Linux" and os.getenv("AEC_ENABLED", "true").strip().lower() in {"1", "true", "yes", "on"}
AEC_SOURCE = os.getenv("AEC_SOURCE", "aec_source").strip()
AEC_SINK = os.getenv("AEC_SINK", "aec_sink").strip()
RECOGNITION_SAMPLE_RATE = int(os.getenv("RECOGNITION_SAMPLE_RATE", "16000"))
PHYSICAL_MIC_DEVICE = os.getenv("PHYSICAL_MIC_DEVICE", "plughw:seeed2micvoicec,0").strip()
PHYSICAL_SPEAKER_DEVICE = os.getenv("PHYSICAL_SPEAKER_DEVICE", "alsa/plughw:CARD=seeed2micvoicec,DEV=0").strip()
SPEAKER_DEVICE = (f"pulse/{AEC_SINK}" if AEC_ENABLED else
                  "auto" if platform.system() == "Darwin" else
                  os.getenv("SPEAKER_DEVICE", PHYSICAL_SPEAKER_DEVICE).strip())
INPUT_RATE = 16000
OUTPUT_RATE = 24000
CHUNK_MS = int(os.getenv("PINGO_CHUNK_MS", "40"))
INPUT_BYTES = INPUT_RATE * CHUNK_MS // 1000 * 2
OUTPUT_BYTES = OUTPUT_RATE * CHUNK_MS // 1000 * 2


def _require_commands(*commands: str) -> None:
    missing = [name for name in commands if shutil.which(name) is None]
    if missing:
        raise RuntimeError("Missing required commands: " + ", ".join(missing))



def _list_pulse_nodes(kind: str) -> str:
    result = subprocess.run(
        ["pactl", "list", "short", kind], capture_output=True, text=True, check=False, timeout=8
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or f"Unable to list PulseAudio {kind}")
    return result.stdout


def _validate_aec_nodes() -> None:
    _require_commands("pactl")
    for kind, node in (("sources", AEC_SOURCE), ("sinks", AEC_SINK)):
        names = {line.split()[1] for line in _list_pulse_nodes(kind).splitlines()
                 if len(line.split()) >= 2}
        if not node or node not in names:
            raise RuntimeError(f"PipeWire/PulseAudio {kind} node {node!r} not found. "
                               "Run pactl list short sources/sinks as your login user.")


def validate_audio_runtime() -> None:
    _require_commands("mpv")
    if AEC_ENABLED:
        _require_commands("parec", "timeout")
        _validate_aec_nodes()
    elif platform.system() != "Darwin":
        _require_commands("arecord")


def record_wav(output_file: str | Path, duration: float) -> None:
    """Record mono speech to a WAV file from the cleaned AEC source."""
    output = Path(output_file).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.unlink(missing_ok=True)
    duration = max(0.5, float(duration))

    if platform.system() == "Darwin":
        import sounddevice as sd
        mic, _ = live_audio_devices()
        frames = int(RECOGNITION_SAMPLE_RATE * duration)
        data = sd.rec(frames, samplerate=RECOGNITION_SAMPLE_RATE, channels=1,
                      dtype="int16", device=mic, blocking=True)
        with wave.open(str(output), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(RECOGNITION_SAMPLE_RATE)
            wav.writeframes(data.tobytes())
        return
    if AEC_ENABLED:
        command = [
            "timeout", "--signal=INT", f"{duration:.2f}",
            "parec", f"--device={AEC_SOURCE}", "--file-format=wav",
            "--format=s16le", f"--rate={RECOGNITION_SAMPLE_RATE}", "--channels=1",
            str(output),
        ]
        accepted_codes = {0, 124, 130}
    else:
        command = [
            "arecord", "-q", "-D", PHYSICAL_MIC_DEVICE, "-f", "S16_LE",
            "-r", str(RECOGNITION_SAMPLE_RATE), "-c", "1", "-d",
            str(max(1, round(duration))), str(output),
        ]
        accepted_codes = {0}

    result = subprocess.run(
        command, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True,
        check=False, timeout=duration + 8,
    )
    if result.returncode not in accepted_codes:
        raise RuntimeError(result.stderr.strip() or f"Recording failed ({result.returncode})")
    if not output.exists() or output.stat().st_size <= 44:
        raise RuntimeError("Recording produced an empty WAV file")


def live_audio_devices():
    """Select PortAudio devices for Gemini mode, independently of legacy ALSA."""
    import platform
    import sounddevice as sd

    def resolve(name):
        value = os.getenv(name, "").strip()
        return int(value) if value.isdecimal() else (value or None)

    mic, speaker = resolve("PINGO_MIC_DEVICE"), resolve("PINGO_SPEAKER_DEVICE")
    sd.check_input_settings(device=mic, channels=1, dtype="int16", samplerate=16000)
    sd.check_output_settings(device=speaker, channels=1, dtype="int16", samplerate=24000)
    return mic, speaker


async def blocking_call(function, *args):
    """Let an in-flight native audio/HTTP operation finish before closing its resources."""
    task = asyncio.create_task(asyncio.to_thread(function, *args))
    try:
        return await asyncio.shield(task)
    except asyncio.CancelledError:
        try:
            await task
        except Exception:
            pass
        raise


class LiveAudio:
    """Raw PCM streams. Linux AEC uses explicit Pulse nodes; other hosts use PortAudio.

    Capture: 16 kHz, mono, signed little-endian 16-bit, 20 ms frames.
    Playback: 24 kHz, mono, signed little-endian 16-bit.
    """

    def __init__(self):
        self.pulse = platform.system() == "Linux" and os.getenv("PINGO_AUDIO_BACKEND", "pulse").strip().lower() == "pulse"
        if AEC_ENABLED and not self.pulse:
            raise RuntimeError("Linux AEC requires PINGO_AUDIO_BACKEND=pulse")
        self.source = AEC_SOURCE if AEC_ENABLED else os.getenv("PINGO_PULSE_SOURCE", "@DEFAULT_SOURCE@")
        self.sink = AEC_SINK if AEC_ENABLED else os.getenv("PINGO_PULSE_SINK", "@DEFAULT_SINK@")
        self.capture = self.playback = None
        self.input_stream = self.output_stream = None
        self.latency_ms = max(20, min(200, int(os.getenv("PINGO_AUDIO_LATENCY_MS", "40"))))

    def _pulse_command(self, recording):
        return ["parec" if recording else "pacat",
                "--record" if recording else "--playback", "--raw",
                f"--device={self.source if recording else self.sink}",
                "--format=s16le", f"--rate={INPUT_RATE if recording else OUTPUT_RATE}",
                "--channels=1", f"--latency-msec={self.latency_ms}",
                "--process-time-msec=20", "--client-name=PINGO-Live"]

    @staticmethod
    async def _spawn(*args, **kwargs):
        task = asyncio.create_task(asyncio.create_subprocess_exec(*args, **kwargs))
        try:
            return await asyncio.shield(task)
        except asyncio.CancelledError:
            proc = await task
            await LiveAudio._kill_process(proc)
            raise

    async def start(self):
        try:
            if self.pulse:
                _require_commands("parec", "pacat")
                if AEC_ENABLED:
                    await blocking_call(_validate_aec_nodes)
                self.capture = await self._spawn(
                    *self._pulse_command(True), stdout=asyncio.subprocess.PIPE,
                    stdin=asyncio.subprocess.DEVNULL, limit=INPUT_BYTES * 4)
                print(f"Live audio: Pulse source={self.source}, sink={self.sink}", flush=True)
            else:
                import sounddevice as sd
                mic, speaker = live_audio_devices()
                self.input_stream = sd.RawInputStream(samplerate=INPUT_RATE,
                    blocksize=INPUT_RATE * CHUNK_MS // 1000, channels=1,
                    dtype="int16", device=mic, latency="low")
                self.output_stream = sd.RawOutputStream(samplerate=OUTPUT_RATE,
                    blocksize=OUTPUT_RATE * CHUNK_MS // 1000, channels=1,
                    dtype="int16", device=speaker, latency=os.getenv("PINGO_PORTAUDIO_OUTPUT_LATENCY", "high"))
                self.input_stream.start()
                self.output_stream.start()
                print(f"Live audio: PortAudio mic={mic}, speaker={speaker}", flush=True)
            return self
        except BaseException:
            await self.close()
            raise

    @staticmethod
    async def _kill_process(proc):
        if proc is None:
            return
        if proc.returncode is None:
            try:
                proc.kill()
            except ProcessLookupError:
                pass
        if proc.stdin is not None:
            proc.stdin.transport.abort()
        # Drain unread capture bytes so the subprocess transport can finish.
        if proc.stdout is not None:
            await proc.stdout.read()
        await proc.wait()

    async def read(self):
        if self.pulse:
            try:
                return await asyncio.wait_for(self.capture.stdout.readexactly(INPUT_BYTES), 3)
            except (asyncio.IncompleteReadError, TimeoutError) as exc:
                raise RuntimeError("AEC microphone stopped delivering PCM; check parec and PipeWire") from exc
        # read() takes frame count (samples), not bytes. INPUT_BYTES // 2 = samples for 16-bit audio
        data, overflow = await blocking_call(self.input_stream.read, INPUT_BYTES // 2)
        if overflow:
            print("Microphone overflow", flush=True)
        return bytes(data)

    async def write(self, data):
        if len(data) % 2:
            raise RuntimeError("Invalid PCM: odd byte count")
        if self.pulse:
            if self.playback is None:
                self.playback = await self._spawn(
                    *self._pulse_command(False), stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.DEVNULL)
                self.playback.stdin.transport.set_write_buffer_limits(high=OUTPUT_BYTES * 6, low=OUTPUT_BYTES * 2)
            if self.playback.returncode is not None:
                raise RuntimeError("AEC speaker process exited; check pacat and PipeWire")
            try:
                self.playback.stdin.write(data)
                await asyncio.wait_for(self.playback.stdin.drain(), 1)
            except (OSError, TimeoutError) as exc:
                raise RuntimeError("AEC speaker stopped accepting PCM") from exc
        else:
            underflow = await blocking_call(self.output_stream.write, data)
            if underflow:
                print("Speaker underflow", flush=True)

    async def flush(self):
        """Discard pending playback, including audio already handed to the player."""
        if self.pulse:
            proc, self.playback = self.playback, None
            await self._kill_process(proc)
        elif self.output_stream is not None:
            self.output_stream.abort()
            self.output_stream.start()

    async def close(self):
        try:
            await self._kill_process(self.playback)
        finally:
            self.playback = None
            try:
                await self._kill_process(self.capture)
            finally:
                self.capture = None
                for stream in (self.output_stream, self.input_stream):
                    if stream is not None:
                        try:
                            stream.abort()
                        finally:
                            stream.close()
                self.output_stream = self.input_stream = None
