import sounddevice as sd
import soundfile as sf
import time

INPUT_DEVICE = 0
OUTPUT_DEVICE = 0

RECORD_SECONDS = 5
OUTPUT_FILE = "respeaker_test.wav"
SAMPLE_RATE = 16000
CHANNELS = 2

sd.default.device = (INPUT_DEVICE, OUTPUT_DEVICE)

print("Recording starts in 2 seconds...")
time.sleep(2)

print("Recording... speak now")
audio = sd.rec(
    int(RECORD_SECONDS * SAMPLE_RATE),
    samplerate=SAMPLE_RATE,
    channels=CHANNELS,
    dtype="int16",
    device=INPUT_DEVICE
)

sd.wait()
print("Recording finished")

sf.write(OUTPUT_FILE, audio, SAMPLE_RATE)
print("Saved:", OUTPUT_FILE)

print("Playing back...")
data, samplerate = sf.read(OUTPUT_FILE)
sd.play(data, samplerate, device=OUTPUT_DEVICE)
sd.wait()

print("Done")
