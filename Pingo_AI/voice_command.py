import speech_recognition as sr
import requests

API_URL = "http://127.0.0.1:8000/youtube/play-song/"

recognizer = sr.Recognizer()

print("Available microphones:")
for index, name in enumerate(sr.Microphone.list_microphone_names()):
    print(index, name)

MIC_INDEX = None  # later we can set USB mic index if needed

with sr.Microphone(device_index=MIC_INDEX) as source:
    print("Adjusting noise...")
    recognizer.adjust_for_ambient_noise(source, duration=1)

    print("Speak song command now...")
    audio = recognizer.listen(source, timeout=5, phrase_time_limit=6)

try:
    command = recognizer.recognize_google(audio)
    print("You said:", command)

    response = requests.post(API_URL, json={"command": command})
    print(response.json())

except Exception as e:
    print("Error:", e)
