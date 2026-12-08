import os
import json
import socket
from pathlib import Path
import re
import subprocess
import time
import requests

from dotenv import load_dotenv
from google import genai
from gtts import gTTS
import requests
import speech_recognition as sr

load_dotenv()
from audio_runtime import record_wav, SPEAKER_DEVICE
from music.light_voice import LIGHT_TOOLS, LIGHT_INSTRUCTIONS, execute_light_tool
from music.fleet_client import configured as fleet_configured, record_usage as fleet_record_usage, call as fleet_call
LOCAL_DJANGO_BASE_URL=os.getenv("LOCAL_DJANGO_BASE_URL", "http://127.0.0.1:8000").rstrip("/")
DJANGO_PLAY_URL = f"{LOCAL_DJANGO_BASE_URL}/youtube/play-song/"
DJANGO_STOP_URL = f"{LOCAL_DJANGO_BASE_URL}/youtube/stop-song/"
DJANGO_VOLUME_UP_URL = f"{LOCAL_DJANGO_BASE_URL}/audio/volume-up/"
DJANGO_VOLUME_DOWN_URL = f"{LOCAL_DJANGO_BASE_URL}/audio/volume-down/"
DJANGO_SET_VOLUME_URL = f"{LOCAL_DJANGO_BASE_URL}/audio/set-volume/"
DJANGO_MUTE_URL = f"{LOCAL_DJANGO_BASE_URL}/audio/mute/"
DJANGO_UNMUTE_URL = f"{LOCAL_DJANGO_BASE_URL}/audio/unmute/"
DJANGO_CURRENT_VOLUME_URL = (
    f"{LOCAL_DJANGO_BASE_URL}/audio/current-volume/"
)


music_playing = False
CLOUD_API_BASE_URL = os.getenv(
    "CLOUD_API_BASE_URL",
    "https://192.168.0.39:8000",
).rstrip("/")

DEVICE_ID = os.getenv("DEVICE_ID")
DEVICE_TOKEN = os.getenv("DEVICE_TOKEN")
BOLLARD_ID = os.getenv("BOLLARD_ID")

CLOUD_AI_URL = (
    f"{CLOUD_API_BASE_URL}/api/ai/device/ask/"
)
USB_MIC_DEVICE = "plughw:seeed2micvoicec,0"
ACTIVE_SECONDS = 180  # 3 minutes

NORMAL_MUSIC_VOLUME = 85

# Do not lower music during wake-word checking.
WAKE_LISTEN_VOLUME = NORMAL_MUSIC_VOLUME

# Lower music only after Pingo is detected.
DUCKED_MUSIC_VOLUME = 20

MUSIC_VOLUME_STEP = 10
MUSIC_WAKE_RECORD_SECONDS = 2
MUSIC_COMMAND_RECORD_SECONDS = 4

def set_speaker_volume(volume):
    try:
        safe_volume = max(0, min(100, int(volume)))

        response = requests.post(
            DJANGO_SET_VOLUME_URL,
            json={"volume": safe_volume},
            timeout=5,
        )

        try:
            data = response.json()
        except ValueError:
            data = {}

        if response.status_code != 200:
            print(
                "Unable to set volume:",
                response.status_code,
                response.text,
            )
            return False, data.get(
                "error",
                "Unable to set speaker volume.",
            )

        return True, data.get(
            "message",
            f"Volume set to {safe_volume}",
        )

    except requests.RequestException as exc:
        print("Volume request failed:", exc)
        return False, "Volume request failed."
current_music_volume = NORMAL_MUSIC_VOLUME
WAKE_WORDS = [
    # Main wake word
    "pingo",
    "hey pingo",
    "ok pingo",
    "okay pingo",
    "hello pingo",
    "hi pingo",
    "yo pingo",
    "pingo please",
    # Common English / Indian accent STT spellings
    "pingu",
    "pinggo",
    "pingoo",
    "pinguo",
    "pinga",
    "pengo",
    "pengu",
    "pangu",
    "pango",
    "bingo",
    "bingu",
    "bingoo",
    "ping o",
    "pin go",
    "pin-go",
    "ping-go",
    "p in go",
    "pingo ai",
    "pingo assistant",
    "pingo ji",
    # With hey / ok / hello variants
    "hey pingu",
    "hey pingoo",
    "hey pinggo",
    "hey pengo",
    "hey bingo",
    "hey bingu",
    "hey pango",
    "hey pin go",
    "hey ping o",
    "ok pingu",
    "ok pingoo",
    "ok pinggo",
    "ok pengo",
    "ok bingo",
    "ok bingu",
    "ok pango",
    "ok pin go",
    "ok ping o",
    "okay pingu",
    "okay pingoo",
    "okay pinggo",
    "okay pengo",
    "okay bingo",
    "okay bingu",
    "okay pango",
    "okay pin go",
    "okay ping o",
    "hello pingu",
    "hello pingoo",
    "hello pinggo",
    "hello pengo",
    "hello bingo",
    "hello bingu",
    "hello pango",
    "hi pingu",
    "hi pingoo",
    "hi pinggo",
    "hi pengo",
    "hi bingo",
    "hi bingu",
    "hi pango",
    # Whisper / STT mistakes common with Indian pronunciation
    "pinka",
    "pinku",
    "pinko",
    "pengoo",
    "bengo",
    "pingo pingo",
    "pingu pingu",
    "bingo pingo",
    "pingo ji",
    "pingu ji",
    "bingo ji",
    "hey pingo ji",
    "ok pingo ji",
    "okay pingo ji",
    # Hindi spoken variants written in English
    "pingo suno",
    "pingu suno",
    "pingo sun",
    "pingu sun",
    "pingo chalu",
    "pingu chalu",
    "pingo start",
    "pingu start",
    "pingo bhai",
    "pingu bhai",
    "are pingo",
    "arre pingo",
    "arey pingo",
    "are pingu",
    "arre pingu",
    "arey pingu",
    "oye pingo",
    "oye pingu",
    "hello pingo ji",
    "namaste pingo",
    "namaste pingu",
    # Hindi script variants
    "पिन्गो",
    "पिनगो",
    "पिंगो सुनो",
    "पिंगू सुनो",
    "हे पिंगो",
    "हे प营造",
    "हे पिंगू",
    "ओके पिंगो",
    "ओके पिंगू",
    "हेलो पिंगो",
    "हेलो पिंगू",
    "नमस्ते पिंगो",
    "नमस्ते पिंगू",
    "अरे पिंगो",
    "अरे पिंगू",
    "ओए पिंगो",
    "ओए पिंगू",
    "पिंगो जी",
    "पिंगू जी",
    " बिंगो",
    # Telugu spoken variants written in English
    "pingo ra",
    "pingu ra",
    "pingo raa",
    "pingu raa",
    "pingo rey",
    "pingu rey",
    "pingo oye",
    "pingu oye",
    "pingo vinava",
    "pingu vinava",
    "pingo vinara",
    "pingu vinara",
    "pingo start chey",
    "pingu start chey",
    "pingo open chey",
    "pingu open chey",
    "pingo cheppu",
    "pingu cheppu",
    "pingo anna",
    "pingu anna",
    "hey pingo ra",
    "hey pingu ra",
    "ok pingo ra",
    "ok pingu ra",
    # Telugu script variants
    "పింగో",
    "పింగూ",
    "పిన్గో",
    "పింగో రా",
    "పింగూ రా",
    "పింగో రేయ్",
    "పింగూ రేయ్",
    "హే పింగో",
    "హే పింగూ",
    "ఓకే పింగో",
    "ఓకే పింగూ",
    "హలో పింగో",
    "హలో పింగూ",
    "పింగో వినవా",
    "పింగూ వినవా",
    "పింగో వినరా",
    "పింగూ వినరా",
    "పింగో చెప్పు",
    "పింగూ చెప్పు",
    "పింగో స్టార్ట్ చెయ్",
    "పింగూ స్టార్ట్ చెయ్",
    "పింగో ఓపెన్ చెయ్",
    "పింగూ ఓపెన్ చెయ్",
    "పింగో అన్నా",
    "పింగూ అన్నా",
    # Very common wrong detections
    "bingo",
    "bingu",
    "bengal",
    "penguin",
    "pinguin",
    "pingoing",
    "pinging",
]
def validate_configuration():
    missing = []

    if not CLOUD_API_BASE_URL:
        missing.append("CLOUD_API_BASE_URL")

    if not DEVICE_ID:
        missing.append("DEVICE_ID")

    if not DEVICE_TOKEN:
        missing.append("DEVICE_TOKEN")

    if not BOLLARD_ID:
        missing.append("BOLLARD_ID")

    if missing:
        raise RuntimeError(
            "Missing required environment variables: "
            + ", ".join(missing)
        )

def clean_text(text):
    return text.lower().strip()


def contains_telugu(text):
    return any("\u0C00" <= ch <= "\u0C7F" for ch in text)


def contains_hindi(text):
    return any("\u0900" <= ch <= "\u097F" for ch in text)


def remove_wake_word(command):
    text = clean_text(command)
    for word in sorted(WAKE_WORDS, key=len, reverse=True):
        text = text.replace(word.lower(), "").strip()
    return text


def has_wake_word(command):
    text = clean_text(command)
    return any(word.lower() in text for word in WAKE_WORDS)


def detect_language_from_recognition(lang_code):
    if lang_code == "te-IN":
        return "Telugu", "te"
    if lang_code == "hi-IN":
        return "Hindi", "hi"
    return "English", "en"


def speak_text(text, lang_code="en"):
    if not text:
        return

    print("Assistant:", text)

    mp3_file = "reply.mp3"

    try:
        tts = gTTS(text=text, lang=lang_code)
        tts.save(mp3_file)

        result = subprocess.run(
            [
                "mpv",
                "--no-video",
                "--really-quiet",
                "--volume=85",
                f"--audio-device={SPEAKER_DEVICE}",
                mp3_file,
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
            check=False,
        )

        if result.returncode != 0:
            print(
                "MPV playback error:",
                result.stderr.strip(),
            )

    except Exception as e:
        print("TTS Error:", e)

    finally:
        if os.path.exists(mp3_file):
            try:
                os.remove(mp3_file)
            except OSError:
                pass

def contains_any_phrase(text, phrases):
    q = clean_text(text)
    return any(phrase in q for phrase in phrases)


def is_strong_telugu_command(text):
    """Return True only when the transcript contains real Telugu grammar.

    English speech is often transliterated into Telugu script by the Telugu
    recognizer. Loan words such as కంపెనీ, ఎక్స్ప్లెయిన్, అబౌట్, ప్లే and
    సాంగ్ are not enough by themselves to classify the user's language as
    Telugu.
    """
    q = remove_wake_word(text)
    telugu_markers = [
        "గురించి",
        "చెప్పండి",
        "చెప్పు",
        "ఏమిటి",
        "ఏంటి",
        "ఎవరు",
        "ఎక్కడ",
        "ఎప్పుడు",
        "ఎందుకు",
        "ఎలా",
        "అంటే",
        "కావాలి",
        "వద్దు",
        "ఉందా",
        "ఉంది",
        "నాకు",
        "మీరు",
        "నువ్వు",
        "తెలియజేయండి",
        "వివరించండి",
        "వివరంగా",
        "పెట్టండి",
        "ఆపు",
        "పెంచు",
        "తగ్గించు",
    ]
    return contains_telugu(q) and contains_any_phrase(q, telugu_markers)


def is_transliterated_telugu(text):
    q = remove_wake_word(text)
    markers = [
        "gurinchi",
        "cheppandi",
        "cheppu",
        "enti",
        "emiti",
        "evaru",
        "ekkada",
        "eppudu",
        "enduku",
        "ela",
        "ante",
        "kavali",
        "vaddu",
        "naaku",
        "naku",
        "meeru",
        "nuvvu",
        "vivarinchandi",
        "vivaranga",
        "pettandi",
        "aapu",
        "penchu",
        "tagginchu",
    ]
    words = set(re.findall(r"[a-zA-Z']+", q.lower()))
    return any(marker in words for marker in markers)


def is_strong_hindi_command(text):
    """Return True only when the transcript contains real Hindi grammar."""
    q = remove_wake_word(text)
    hindi_markers = [
        "क्या",
        "कौन",
        "कहाँ",
        "कब",
        "क्यों",
        "कैसे",
        "के बारे में",
        "बताओ",
        "बताइए",
        "समझाओ",
        "समझाइए",
        "चाहिए",
        "नहीं",
        "मुझे",
        "आप",
        "तुम",
        "रुको",
        "बढ़ाओ",
        "कम करो",
    ]
    return contains_hindi(q) and contains_any_phrase(q, hindi_markers)


def is_transliterated_hindi(text):
    q = remove_wake_word(text)
    markers = [
        "kya",
        "kaun",
        "kahan",
        "kab",
        "kyon",
        "kyun",
        "kaise",
        "batao",
        "bataiye",
        "samjhao",
        "samjhaiye",
        "chahiye",
        "nahi",
        "mujhe",
        "aap",
        "tum",
        "ke bare mein",
        "ke baare mein",
    ]
    return contains_any_phrase(q, markers)


def is_clear_english_command(text):
    q = remove_wake_word(text)
    english_words = {
        "who", "what", "when", "where", "why", "how", "which",
        "your", "name", "you", "explain", "about", "tell", "describe",
        "company", "meaning", "mean", "use", "uses", "features", "play",
        "song", "music", "stop", "volume", "mute", "unmute", "is", "are",
        "can", "does", "do", "please",
    }
    words = set(re.findall(r"[a-zA-Z']+", q.lower()))
    return bool(words & english_words)


def choose_best_recognition(results):
    en_result = None
    te_result = None
    hi_result = None

    for text, lang in results:
        if lang == "en-IN":
            en_result = (text, lang)
        elif lang == "te-IN":
            te_result = (text, lang)
        elif lang == "hi-IN":
            hi_result = (text, lang)

    # Detect genuine Telugu/Hindi grammar before generic English words such as
    # "company". This makes "Jasper company gurinchi cheppandi" Telugu, while
    # "explain about Deloitte company" remains English.
    if te_result and is_strong_telugu_command(te_result[0]):
        return te_result
    if en_result and is_transliterated_telugu(en_result[0]):
        return en_result[0], "te-IN"

    if hi_result and is_strong_hindi_command(hi_result[0]):
        return hi_result
    if en_result and is_transliterated_hindi(en_result[0]):
        return en_result[0], "hi-IN"

    if en_result and is_clear_english_command(en_result[0]):
        return en_result

    for text, lang in results:
        if has_wake_word(text):
            return text, lang

    # Prefer English as the safest fallback when no language has strong
    # grammatical evidence.
    if en_result:
        return en_result
    return results[0]

def question_matches(q, keywords):
    return any(keyword in q for keyword in keywords)


def get_fixed_answer(question, language_name):
    q = clean_text(question)
    fixed_questions = [
        {
            "keywords": [
                "who are you",
                "what are you",
                "మీరు ఎవరు",
                "నువ్వు ఎవరు",
                "నీవు ఎవరు",
                "आप कौन हो",
                "तुम कौन हो",
            ],
            "answers": {
                "English": "I am Arcot Bollard Voice Assistant. I can answer your voice commands.",
                "Telugu": "నేను ఆర్కాట్ బోలార్డ్ వాయిస్ అసిస్టెంట్‌ని. మీ వాయిస్ కమాండ్స్‌కి సమాధానం ఇస్తాను.",
                "Hindi": "मैं आर्कोट बोलार्ड वॉइस असिस्टेंट हूँ। मैं आपके वॉइस कमांड्स का जवाब देता हूँ।",
            },
        },
        {
            "keywords": [
                "what is your name",
                "your name",
                "మీ పేరు",
                "నీ పేరు",
                "మీ పేరు ఏమిటి",
                "నీ పేరు ఏమిటి",
                "आपका नाम",
                "तुम्हारा नाम",
            ],
            "answers": {
                "English": "My name is Arcot Bollard Assistant.",
                "Telugu": "నా పేరు ఆర్కాట్ బోలార్డ్ అసిస్టెంట్.",
                "Hindi": "मेरा नाम आर्कोट बोलार्ड असिस्टेंट है।",
            },
        },
        {
            "keywords": [
                "what is bollard",
                "bollard meaning",
                "what is mean by bollard",
                "బోలార్డ్ అంటే",
                "బోలార్డ్ అంటే ఏమిటి",
                "बोलार्ड क्या है",
                "बोलार्ड का मतलब",
            ],
            "answers": {
                "English": "A bollard is a strong safety post. It is used to control vehicle entry and improve security.",
                "Telugu": "బోలార్డ్ అనేది భద్రత కోసం ఉపయోగించే బలమైన పోల్. ఇది వాహనాల ప్రవేశాన్ని నియంత్రించడానికి ఉపయోగపడుతుంది.",
                "Hindi": "बोलार्ड एक मजबूत सुरक्षा पोल होता है। यह वाहनों की एंट्री को नियंत्रित करने के लिए उपयोग होता है।",
            },
        },
        {
            "keywords": [
                "use of bollard",
                "uses of bollard",
                "what is the use",
                "బోలార్డ్ ఉపయోగం",
                "బోలార్డ్ ఉపయోగాలు",
                "बोलार्ड का उपयोग",
                "बोलार्ड के उपयोग",
            ],
            "answers": {
                "English": "Bollards are used to control vehicle entry, improve security, protect buildings, and reduce accidents.",
                "Telugu": "బోలార్డ్ వాహనాల ప్రవేశాన్ని నియంత్రించడానికి, భద్రత పెంచడానికి, భవనాలను రక్షించడానికి ఉపయోగపడుతుంది.",
                "Hindi": "बोलार्ड वाहनों की एंट्री कंट्रोल करने, सुरक्षा बढ़ाने और बिल्डिंग को बचाने के लिए उपयोग होता है।",
            },
        },
        {
            "keywords": [
                "features of bollard",
                "features of bollards",
                "bollard features",
                "బోలార్డ్ ఫీచర్స్",
                "బోలార్డ్ లక్షణాలు",
                "बोलार्ड फीचर्स",
                "बोलार्ड की विशेषताएं",
            ],
            "answers": {
                "English": "Bollard features include automatic operation, remote control, strong body, safety sensors, and emergency control.",
                "Telugu": "బోలార్డ్ ఫీచర్స్‌లో ఆటోమేటిక్ ఆపరేషన్, రిమోట్ కంట్రోల్, బలమైన బాడీ, సేఫ్టీ సెన్సార్లు మరియు ఎమర్జెన్సీ కంట్రోల్ ఉంటాయి.",
                "Hindi": "बोलार्ड के फीचर्स में ऑटोमैटिक ऑपरेशन, रिमोट推, मजबूत बॉडी, सेफ्टी सेंसर और इमरजेंसी कंट्रोल होते हैं।",
            },
        },
    ]

    for item in fixed_questions:
        if question_matches(q, item["keywords"]):
            print("Fixed answer matched. Gemini API not called.")
            return item["answers"].get(
                language_name, item["answers"]["English"]
            )
    return None


def ask_gemini(question, language_name):
    try:
        response = requests.post(
            CLOUD_AI_URL,
            headers={
                "Authorization": (
                    f"Device {DEVICE_TOKEN}"
                ),
                "X-Device-ID": DEVICE_ID,
                "Content-Type": "application/json",
            },
            json={
                "bollard_id": BOLLARD_ID,
                "question": question,
                "language": language_name,
            },
            timeout=(5, 60),
        )
    except requests.Timeout:
        return (
            "The AI server took too long to respond. "
            "Please try again."
        )
    except requests.ConnectionError:
        return (
            "The cloud AI service is unavailable. "
            "Please check the internet connection."
        )
    except requests.RequestException as exc:
        print("Cloud AI error:", exc)
        return "Unable to contact the AI service."

    try:
        data = response.json()
    except ValueError:
        print(
            "Invalid server response:",
            response.text[:500],
        )
        return "The AI server returned an invalid response."

    if response.status_code == 200:
        return data.get(
            "answer",
            "The AI response was empty.",
        )

    code = data.get("code")
    detail = data.get(
        "detail",
        "The AI request failed.",
    )

    print(
        "Cloud AI request failed:",
        response.status_code,
        code,
        detail,
    )

    if code == "subscription_inactive":
        return (
            "Your Gemini subscription is not active. "
            "Please contact the administrator."
        )

    if code == "gemini_disabled":
        return (
            "Gemini access is disabled "
            "for this bollard."
        )

    if code == "token_limit_exceeded":
        return (
            "The monthly Gemini usage limit "
            "has been reached."
        )

    if response.status_code == 401:
        return (
            "This Raspberry Pi is not authenticated."
        )

    return detail
def get_explanation_prompt(language_name):
    if language_name == "Telugu":
        return "దీనిని మరింత వివరంగా చెప్పాలా?"
    if language_name == "Hindi":
        return "क्या आप चाहते हैं कि मैं इसे विस्तार से समझाऊँ?"
    return "Do you want me to explain it briefly?"


def get_yes_response(language_name):
    if language_name == "Telugu":
        return "సరే, మరింత వివరంగా చెబుతున్నాను."
    if language_name == "Hindi":
        return "ठीक है, मैं इसे विस्तार से समझाता हूँ।"
    return "Okay, I will explain it briefly."


def get_no_response(language_name):
    if language_name == "Telugu":
        return "సరే."
    if language_name == "Hindi":
        return "ठीक है।"
    return "Okay."


def normalize_confirmation(text):
    q = clean_text(text)
    q = re.sub(r"[^a-z0-9\u0900-\u097f\u0c00-\u0c7f\s']", " ", q)
    return " ".join(q.split())


def is_yes_response(text):
    q = normalize_confirmation(text)
    exact_yes = {
        # English
        "yes", "yeah", "yep", "yaa", "yaaa", "sure", "ok", "okay",
        "yes please", "okay explain", "ok explain", "please explain",
        "explain it", "explain briefly", "explain it briefly",
        "tell me more", "continue", "go ahead", "you can",
        # Telugu script
        "అవును", "అవునండి", "అవును చెప్పండి", "అవును వివరించండి",
        "సరే", "సరే చెప్పండి", "సరే వివరించండి", "చెప్పండి",
        "వివరంగా చెప్పండి", "వివరించండి", "కొనసాగించండి",
        # Telugu spoken in English letters
        "avunu", "avunandi", "avunu cheppandi", "avunu vivarinchandi",
        "sare", "sare cheppandi", "sare vivarinchandi",
        "cheppandi", "vivaranga cheppandi", "vivarinchandi",
        "konasaginchandi",
        # Hindi script
        "हाँ", "हां", "जी हाँ", "जी हां", "हाँ बताइए", "हां बताइए",
        "जी बताइए", "ठीक है", "ठीक है बताइए", "बताइए",
        "विस्तार से बताइए", "समझाइए", "आगे बताइए",
        # Hindi spoken in English letters
        "haan", "han", "haa", "ji haan", "ji han", "haan ji",
        "haan bataiye", "han bataiye", "ji bataiye", "thik hai",
        "theek hai", "thik hai bataiye", "theek hai bataiye",
        "bataiye", "samjhaiye", "aage bataiye", "continue kijiye",
        # Common STT forms of English yes
        "ఎస్", "యెస్", "यस", "येस",
    }
    return q in exact_yes


def is_no_response(text):
    q = normalize_confirmation(text)
    exact_no = {
        # English
        "no", "nope", "not needed", "no need", "i don't want",
        "i dont want", "i do not want", "i don't need", "i dont need",
        "i do not need", "that's enough", "that is enough",
        "stop explanation",
        # Telugu script
        "వద్దు", "వద్దండి", "అవసరం లేదు", "నాకు వద్దు", "నాకు అవసరం లేదు",
        "చాలు", "చాలు లే", "చెప్పొద్దు", "వివరించొద్దు",
        # Telugu spoken in English letters
        "vaddu", "vaddandi", "avasaram ledu", "naaku vaddu",
        "naku vaddu", "naaku avasaram ledu", "naku avasaram ledu",
        "chaalu", "chalu", "cheppoddu", "vivarinchoddu",
        # Hindi script
        "नहीं", "नही", "नहीं जी", "नही जी", "मत बताओ", "मत बताइए",
        "ज़रूरत नहीं", "जरूरत नहीं", "मुझे नहीं चाहिए",
        "नहीं चाहिए", "रहने दीजिए", "छोड़िए", "बस",
        # Hindi spoken in English letters
        "nahi", "nahin", "nahi ji", "nahin ji", "mat batao",
        "mat bataiye", "zarurat nahi", "jarurat nahi",
        "mujhe nahi chahiye", "nahi chahiye", "rehne dijiye",
        "chhodiye", "bas",
        # Common STT forms of English no
        "నో", "नो",
    }
    return q in exact_no

def listen_for_confirmation(recognizer):
    """Record once and check every language result for a yes/no response.

    A short English word such as "yes" can be returned as Telugu "ఎస్" or
    Hindi "यस". Checking all recognition alternatives prevents the normal
    command-language selector from choosing the wrong transcript.
    """
    wav_file = "command.wav"
    print("Listening... speak now")
    record_wav(wav_file, 5)

    with sr.AudioFile(wav_file) as source:
        audio = recognizer.record(source)

    results = []
    for lang in ["te-IN", "hi-IN", "en-IN"]:
        try:
            text = recognizer.recognize_google(audio, language=lang)
            if text:
                print(f"Confirmation recognized using {lang}: {text}")
                results.append((text, lang))
        except sr.UnknownValueError:
            pass
        except sr.RequestError as e:
            print("Google Speech API error:", e)

    if not results:
        raise sr.UnknownValueError()

    # A negative answer gets priority so phrases such as "no, okay" do not
    # accidentally trigger an explanation because they contain "okay".
    for text, lang in results:
        if is_no_response(text):
            return "no", text, lang

    for text, lang in results:
        if is_yes_response(text):
            return "yes", text, lang

    # Return the English alternative for clearer logging when available.
    for text, lang in results:
        if lang == "en-IN":
            return "unknown", text, lang

    return "unknown", results[0][0], results[0][1]


def handle_gemini_follow_up(
    recognizer,
    original_question,
    language_name,
    tts_lang,
):
    speak_text(get_explanation_prompt(language_name), tts_lang)

    try:
        confirmation, follow_up, follow_up_lang = listen_for_confirmation(
            recognizer
        )
        print("Explanation response:", follow_up)
        print("Confirmation result:", confirmation)
        _ = follow_up_lang

        if confirmation == "yes":
            speak_text(get_yes_response(language_name), tts_lang)
            detailed_answer = ask_gemini(
                original_question,
                language_name,
            )
            speak_text(detailed_answer, tts_lang)
            return

        if confirmation == "no":
            speak_text(get_no_response(language_name), tts_lang)
            return

        print("Follow-up was neither a clear yes nor a clear no.")
        if language_name == "Telugu":
            speak_text(
                "మీ సమాధానం స్పష్టంగా అర్థం కాలేదు. నేను మళ్లీ వినడానికి సిద్ధంగా ఉన్నాను.",
                "te",
            )
        elif language_name == "Hindi":
            speak_text(
                "आपका जवाब स्पष्ट नहीं था। मैं अगले कमांड के लिए सुन रहा हूँ।",
                "hi",
            )
        else:
            speak_text(
                "I did not understand your response. I am listening for the next command.",
                "en",
            )

    except sr.UnknownValueError:
        print("Could not understand the explanation confirmation.")
    except Exception as e:
        print("Explanation follow-up error:", e)


def is_song_command(command):
    text = clean_text(command)
    song_words = [
        "play",
        "song",
        "songs",
        "music",
        "gana",
        "gaana",
        "bajao",
        "chalao",
        "paata",
        "pata",
        "పాట",
        "సాంగ్",
        "మ్యూజిక్",
        "ప్లే",
        "గానం",
        "పాడండి",
        "गाना",
        "गाने",
        "सॉन्ग",
        "म्यूजिक",
        "बजाओ",
        "चलाओ",
    ]
    return any(word in text for word in song_words)


def play_song(command):
    try:
        response = requests.post(
            DJANGO_PLAY_URL, json={"command": command}, timeout=30
        )
        print("Status Code:", response.status_code)
        print("Raw Response:", response.text[:500])
        try:
            data = response.json()
        except Exception:
            return False, "Music API did not return JSON. Check Django URL."

        print("Music Response:", data)
        if response.status_code == 200:
            return True, data.get("message", "Playing song now")
        return False, data.get("error", "Could not play song")
    except Exception as e:
        print("Music error:", e)
        return False, "Music error"


def stop_song():
    try:
        response = requests.post(DJANGO_STOP_URL, timeout=10)
        data = response.json()
        if response.status_code == 200:
            return True, data.get("message", "Song stopped")
        return False, data.get("error", "Unable to stop")
    except Exception as e:
        print(e)
        return False, "Unable to stop"


def volume_up():
    try:
        response = requests.post(DJANGO_VOLUME_UP_URL, timeout=10)
        data = response.json()
        if not response.ok:
            return False, data.get("error", "Volume request failed")
        return True, data["message"]
    except Exception:
        return False, "Unable to increase volume."


def volume_down():
    try:
        response = requests.post(DJANGO_VOLUME_DOWN_URL, timeout=10)
        data = response.json()
        if not response.ok:
            return False, data.get("error", "Volume request failed")
        return True, data["message"]
    except Exception:
        return False, "Unable to decrease volume."


def set_volume(volume):
    try:
        response = requests.post(
            DJANGO_SET_VOLUME_URL, json={"volume": volume}, timeout=10
        )
        data = response.json()
        if not response.ok:
            return False, data.get("error", "Volume request failed")
        return True, data["message"]
    except Exception:
        return False, "Unable to set volume."


def mute():
    try:
        response = requests.post(DJANGO_MUTE_URL, timeout=10)
        data = response.json()
        if not response.ok:
            return False, data.get("error", "Volume request failed")
        return True, data["message"]
    except Exception:
        return False, "Unable to mute."


def unmute():
    try:
        response = requests.post(DJANGO_UNMUTE_URL, timeout=10)
        data = response.json()
        if not response.ok:
            return False, data.get("error", "Volume request failed")
        return True, data["message"]
    except Exception:
        return False, "Unable to unmute."

def record_music_audio(wav_file, duration):
    record_wav(wav_file, duration)


def recognize_music_audio(recognizer, wav_file):
    with sr.AudioFile(wav_file) as source:
        audio = recognizer.record(source)

    results = []

    for lang in ["en-IN", "te-IN", "hi-IN"]:
        try:
            text = recognizer.recognize_google(
                audio,
                language=lang,
            )

            if text:
                print(f"Recognized using {lang}: {text}")
                results.append((text, lang))

        except sr.UnknownValueError:
            pass

        except sr.RequestError as e:
            print("Google Speech API error:", e)

    if not results:
        print(
            "Google Speech Recognition could not detect clear speech. "
            "The music may be louder than your voice."
        )

    return results


def listen_for_pingo_during_music(recognizer):
    """
    Listen for Pingo without lowering or changing the music volume.

    The music is lowered only after Pingo is detected.
    """
    wav_file = "music_wake_word.wav"

    print('Music is playing. Say "Pingo".')

    try:
        record_music_audio(
            wav_file=wav_file,
            duration=MUSIC_WAKE_RECORD_SECONDS,
        )

        results = recognize_music_audio(
            recognizer,
            wav_file,
        )

        if not results:
            return False

        for text, lang in results:
            print(
                f"Wake-word check using {lang}: {text}"
            )

            if has_wake_word(text):
                print("Pingo detected during music.")
                return True

        return False

    except Exception as exc:
        print("Wake-word listening error:", exc)
        return False

    finally:
        if os.path.exists(wav_file):
            try:
                os.remove(wav_file)
            except OSError:
                pass


def listen_for_music_control(recognizer):
    """
    Called only after Pingo is detected.

    Accepts only:
    - stop song
    - volume up
    - volume down
    """
    wav_file = "music_control.wav"

    print(
        "Music lowered. Say stop the song, "
        "volume up, or volume down."
    )

    record_music_audio(
        wav_file=wav_file,
        duration=MUSIC_COMMAND_RECORD_SECONDS,
    )

    results = recognize_music_audio(
        recognizer,
        wav_file,
    )

    if not results:
        raise sr.UnknownValueError()

    stop_commands = [
        "stop",
        "stop song",
        "stop the song",
        "stop music",
        "stop the music",
        "stop playing",
        "స్టాప్",
        "ఆపు",
        "పాట ఆపు",
        "మ్యూజిక్ ఆపు",
        "रुको",
        "बंद",
        "गाना बंद करो",
        "म्यूजिक बंद करो",
    ]

    volume_up_commands = [
        "volume up",
        "increase volume",
        "increase the volume",
        "raise volume",
        "raise the volume",
        "louder",
        "make it louder",
        "వాల్యూమ్ అప్",
        "వాల్యూం పెంచు",
        "వాల్యూమ్ పెంచు",
        "సౌండ్ పెంచు",
        "वॉल्यूम अप",
        "वॉल्यूम बढ़ाओ",
        "आवाज़ बढ़ाओ",
    ]

    volume_down_commands = [
        "volume down",
        "decrease volume",
        "decrease the volume",
        "lower volume",
        "lower the volume",
        "reduce volume",
        "reduce the volume",
        "quieter",
        "make it quieter",
        "వాల్యూమ్ డౌన్",
        "వాల్యూం తగ్గించు",
        "వాల్యూమ్ తగ్గించు",
        "సౌండ్ తగ్గించు",
        "वॉल्यूम डाउन",
        "वॉल्यूम कम करो",
        "आवाज़ कम करो",
    ]

    for text, lang in results:
        cleaned = clean_text(text)

        if any(
            command in cleaned
            for command in volume_up_commands
        ):
            return "volume_up", text, lang

        if any(
            command in cleaned
            for command in volume_down_commands
        ):
            return "volume_down", text, lang

        if any(
            command in cleaned
            for command in stop_commands
        ):
            return "stop", text, lang

    return "unknown", results[0][0], results[0][1]


def handle_music_control_mode(recognizer):
    """
    While music is playing:

    1. Listen for Pingo without changing music volume.
    2. After Pingo is detected, lower the music.
    3. Record one control command.
    4. Stop the song or apply the requested volume.
    """
    global music_playing
    global current_music_volume

    wake_detected = listen_for_pingo_during_music(
        recognizer
    )

    if not wake_detected:
        return

    previous_volume = current_music_volume

    success, message = set_speaker_volume(
        DUCKED_MUSIC_VOLUME
    )

    if not success:
        print(
            "Unable to lower music volume:",
            message,
        )
        return

    time.sleep(0.3)

    try:
        action, text, recognized_lang = (
            listen_for_music_control(recognizer)
        )

        print("Music control heard:", text)
        print(
            "Music control language:",
            recognized_lang,
        )

        if action == "stop":
            success, message = stop_song()

            if success:
                music_playing = False
                print("Assistant:", message)
            else:
                print("Stop-song error:", message)
                set_speaker_volume(previous_volume)

            return

        if action == "volume_up":
            new_volume = min(
                100,
                previous_volume + MUSIC_VOLUME_STEP,
            )

            success, message = set_speaker_volume(
                new_volume
            )

            if success:
                current_music_volume = new_volume
                print(
                    f"Assistant: Volume increased "
                    f"to {new_volume}"
                )
            else:
                print("Volume-up error:", message)
                set_speaker_volume(previous_volume)

            return

        if action == "volume_down":
            new_volume = max(
                0,
                previous_volume - MUSIC_VOLUME_STEP,
            )

            success, message = set_speaker_volume(
                new_volume
            )

            if success:
                current_music_volume = new_volume
                print(
                    f"Assistant: Volume decreased "
                    f"to {new_volume}"
                )
            else:
                print("Volume-down error:", message)
                set_speaker_volume(previous_volume)

            return

        print(
            "Music command not recognized. "
            "Restoring music volume."
        )
        set_speaker_volume(previous_volume)

    except sr.UnknownValueError:
        print(
            "Could not understand music command. "
            "Restoring music volume."
        )
        set_speaker_volume(previous_volume)

    except Exception as exc:
        print("Music control error:", exc)
        set_speaker_volume(previous_volume)

def listen_once(recognizer):
    wav_file = "command.wav"

    print("Listening... speak now")

    record_wav(wav_file, 4)

    with sr.AudioFile(wav_file) as source:
        audio = recognizer.record(source)

    results = []

    # Check English first because music controls are mainly English.
    for lang in ["en-IN", "te-IN", "hi-IN"]:
        try:
            text = recognizer.recognize_google(
                audio,
                language=lang,
            )

            if text:
                print(f"Recognized using {lang}: {text}")
                results.append((text, lang))

        except sr.UnknownValueError:
            pass

        except sr.RequestError as e:
            print("Google Speech API error:", e)

    if not results:
        raise sr.UnknownValueError()

    music_keywords = [
        "stop",
        "song",
        "music",
        "volume",
        "increase",
        "decrease",
        "raise",
        "lower",
        "louder",
        "mute",
        "unmute",
        "స్టాప్",
        "ఆపు",
        "పెంచు",
        "తగ్గించు",
        "మ్యూట్",
        "रुको",
        "बंद",
        "बढ़ाओ",
        "कम करो",
        "म्यूट",
    ]

    for text, lang in results:
        normalized = clean_text(text)

        if any(
            keyword in normalized
            for keyword in music_keywords
        ):
            print(
                f"Music control selected from {lang}: {text}"
            )
            return text, lang

    return choose_best_recognition(results)
def main():
    recognizer = sr.Recognizer()
    recognizer.dynamic_energy_threshold = True
    recognizer.energy_threshold = 300
    recognizer.pause_threshold = 1.0
    recognizer.phrase_threshold = 0.3
    recognizer.non_speaking_duration = 0.5

    active_until = 0
    global music_playing
    global current_music_volume
    print("Using ReSpeaker device:", USB_MIC_DEVICE)

    speak_text(
        "Voice assistant started. Say wake word once. After that I will listen for 3 minutes.",
        "en",
    )

    while True:
        try:
            if music_playing:
                handle_music_control_mode(recognizer)
                time.sleep(0.2)
                continue

            command, recognized_lang = listen_once(recognizer)
            print("You said:", command)

            now = time.time()
            wake_detected = has_wake_word(command)

            if wake_detected:
                active_until = now + ACTIVE_SECONDS
                print("Wake word detected. Assistant active for 3 minutes.")

            is_active = now <= active_until

            if not is_active:
                print("Assistant inactive. Say wake word first.")
                continue

            language_name, tts_lang = detect_language_from_recognition(
                recognized_lang
            )

            stop_words = ["exit", "stop", "quit", "ఆపు", "బంద్", "रुको", "बंद"]
            cleaned_command = clean_text(command)

            # ===============================
            # MUSIC MODE
            # ===============================
            

            if cleaned_command in stop_words:
                speak_text("Assistant stopped", "en")
                break

            if wake_detected:
                actual_command = remove_wake_word(command)
            else:
                actual_command = clean_text(command)

            if not actual_command:
                if language_name == "Telugu":
                    speak_text("చెప్పండి, నేను వినుతున్నాను.", "te")
                elif language_name == "Hindi":
                    speak_text("बताइए, मैं सुन रहा हूँ।", "hi")
                else:
                    speak_text("Yes, I am listening.", "en")
                continue

            # ==========================================
            # VOLUME UP
            # ==========================================
            # ==========================================
            # VOLUME UP
            # ==========================================
            if any(
                x in actual_command
                for x in [
                    "volume up",
                    "increase volume",
                    "raise volume",
                    "louder",
                    "వాల్యూం పెంచు",
                    "సౌండ్ పెంచు",
                    "वॉल्यूम बढ़ाओ",
                    "आवाज़ बढ़ाओ",
                ]
            ):
                success, message = volume_up()

                if success:
                    current_music_volume = min(
                        100,
                        current_music_volume + MUSIC_VOLUME_STEP,
                    )

                speak_text(message, tts_lang)
                continue

            # ==========================================
           # ==========================================
            # VOLUME DOWN
            # ==========================================
            if any(
                x in actual_command
                for x in [
                    "volume down",
                    "decrease volume",
                    "lower volume",
                    "reduce volume",
                    "వాల్యూం తగ్గించు",
                    "సౌండ్ తగ్గించు",
                    "वॉल्यूम कम करो",
                    "आवाज़ कम करो",
                ]
            ):
                success, message = volume_down()

                if success:
                    current_music_volume = max(
                        0,
                        current_music_volume - MUSIC_VOLUME_STEP,
                    )

                speak_text(message, tts_lang)
                continue

            # ==========================================
            # MUTE
            # ==========================================
            if any(x in actual_command for x in ["mute", "మ్యూట్", "म्यूट"]):
                success, message = mute()
                speak_text(message, tts_lang)
                continue

            # ==========================================
            # UNMUTE
            # ==========================================
            if any(
                x in actual_command for x in ["unmute", "అన్ మ్యూట్", "अनम्यूट"]
            ):
                success, message = unmute()
                speak_text(message, tts_lang)
                continue

            # ==========================================
            # SET ABSOLUTE VOLUME (e.g., "set volume to 50")
            # ==========================================
            match = re.search(r"(\d+)", actual_command)
            if match and "volume" in actual_command:
                volume = max(0, min(100, int(match.group(1))))

                success, message = set_volume(volume)

                if success:
                    current_music_volume = volume

                speak_text(message, tts_lang)
                continue

            print("Actual command:", actual_command)
            print("Detected language:", language_name)
            print("Active time left:", int(active_until - now), "seconds")

            success = False  # Initialize success context variable safely
            
            if is_song_command(actual_command):
                print("Song command detected. Gemini API not called.")
                success, message = play_song(actual_command)

                if success:
                    # Do not use TTS because it may speak over the song.
                    print("Assistant:", message)
                else:
                    speak_text(message, tts_lang)

            if success:
                music_playing = True
                current_music_volume = NORMAL_MUSIC_VOLUME
                set_volume(current_music_volume)
            else:
                fixed_answer = get_fixed_answer(actual_command, language_name)
                if fixed_answer is not None:
                    speak_text(fixed_answer, tts_lang)
                else:
                    answer = ask_gemini(
                        actual_command,
                        language_name,
                    )
                    speak_text(answer, tts_lang)

                    handle_gemini_follow_up(
                        recognizer=recognizer,
                        original_question=actual_command,
                        language_name=language_name,
                        tts_lang=tts_lang,
                    )

            time.sleep(1)

        except sr.UnknownValueError:
            print("Could not understand voice")

        except KeyboardInterrupt:
            print("Stopped manually")
            break

        except Exception as e:
            print("Error:", e)


# Gemini Live mode: the legacy Raspberry Pi entry point above is unchanged.
def live_tool_declarations():
    def tool(name, description, properties=None, required=None):
        return {"name": name, "description": description, "parameters": {
            "type": "OBJECT", "properties": properties or {}, "required": required or []}}
    return [
        tool("play_music", "Start music via the existing Django music service. Use YouTube by default; Spotify only if requested.",
             {"song": {"type": "STRING"}, "provider": {"type": "STRING", "enum": ["youtube", "spotify"]}}, ["song"]),
        tool("stop_music", "Stop local YouTube music playback."),
        tool("pause_music", "Pause local YouTube music playback."),
        tool("resume_music", "Resume paused local YouTube music playback."),
        tool("set_volume", "Set speaker volume from 0 to 100.", {"volume": {"type": "INTEGER"}}, ["volume"]),
        tool("volume_up", "Increase speaker volume by 10 percentage points. Use only for louder, increase, turn up, or equivalent requests."),
        tool("volume_down", "Decrease speaker volume by 10 percentage points. Use only for quieter, decrease, reduce, lower, turn down, or equivalent requests."),
        tool("mute", "Mute speaker."),
        tool("unmute", "Restore speaker volume."),
        tool("set_light_named_color", "Set a common light color by name in English, Hindi or Telugu; use explicit RGB for other shades.", {"color": {"type": "STRING"}}, ["color"]),
        tool("set_light_color", "Change the physical RGB light to the requested color. Convert color names to RGB integers, for example red=(255,0,0), green=(0,255,0).", {"r": {"type": "INTEGER"}, "g": {"type": "INTEGER"}, "b": {"type": "INTEGER"}}, ["r", "g", "b"]),
        tool("set_light_power", "Turn the physical light on or off, not the speaker.", {"on": {"type": "BOOLEAN"}}, ["on"]),
        tool("set_light_brightness", "Set physical light brightness in percent, not speaker volume.", {"percent": {"type": "INTEGER"}}, ["percent"]),
        tool("get_local_time", "Get actual local date and time on this computer."),
    ]


def execute_live_tool(name, args):
    """Allowlisted local actions; never execute arbitrary model-generated code."""
    from datetime import datetime
    args = args or {}
    if name in LIGHT_TOOLS:
        return execute_light_tool(name, args, LOCAL_DJANGO_BASE_URL)
    if name == "get_local_time":
        return {"success": True, "local_time": datetime.now().astimezone().isoformat()}
    routes = {"stop_music": "/youtube/stop-song/", "pause_music": "/youtube/pause-song/", "resume_music": "/youtube/resume-song/", "volume_up": "/audio/volume-up/",
              "volume_down": "/audio/volume-down/", "set_volume": "/audio/set-volume/",
              "mute": "/audio/mute/", "unmute": "/audio/unmute/"}
    payload = {}
    if name == "play_music":
        song = args.get("song")
        provider = args.get("provider", "youtube")
        if not isinstance(song, str) or not song.strip() or len(song) > 300 or provider not in {"youtube", "spotify"}:
            return {"success": False, "error": "Invalid song or provider"}
        route = f"/{provider}/play-song/"
        payload = {"command": song.strip()}
    elif name in routes:
        route = routes[name]
        if name == "set_volume":
            volume = args.get("volume")
            if type(volume) is not int or not 0 <= volume <= 100:
                return {"success": False, "error": "Volume must be an integer from 0 to 100"}
            payload = {"volume": volume}
    else:
        return {"success": False, "error": "Unsupported action"}
    try:
        response = requests.post(LOCAL_DJANGO_BASE_URL + route, json=payload, timeout=30)
        data = response.json()
        if response.ok:
            result = {"success": True, "message": data.get("message", "Request accepted"),
                      "title": data.get("title", "")}
            if name in {"volume_up", "volume_down", "set_volume", "mute", "unmute"}:
                if "volume" in data:
                    result["volume"] = data["volume"]
                if "muted" in data:
                    result["muted"] = data["muted"]
            return result
        return {"success": False, "error": data.get("error", "Local service rejected request")}
    except (requests.RequestException, ValueError):
        return {"success": False, "error": "Local Django service unavailable or invalid response"}


class RelativeVolumeGuard:
    """Reject repeated relative adjustments without sleeping or retrying HTTP."""
    def __init__(self, cooldown=3.0, clock=time.monotonic):
        self.cooldown = cooldown
        self.clock = clock
        self.last_attempt = float("-inf")
        self.last_result = None
        self.seen = {}

    def check(self, name, call_id, turn_results):
        if call_id and call_id in self.seen:
            return "duplicate ID", self.seen[call_id]
        if turn_results:
            return "same turn", next(iter(turn_results.values()))
        if self.clock() - self.last_attempt < self.cooldown:
            return "cooldown", self.last_result
        self.last_attempt = self.clock()
        return None, None

    def remember(self, name, call_id, turn_results, result):
        self.last_attempt = self.clock()
        self.last_result = result
        turn_results[name] = result
        self.cache(call_id, result)

    def cache(self, call_id, result):
        if call_id:
            self.seen[call_id] = result
            if len(self.seen) > 256:
                self.seen.pop(next(iter(self.seen)))


async def run_gemini_live():
    import asyncio
    import traceback
    delay = 1
    guard = RelativeVolumeGuard()
    music_guard = {}
    while True:
        try:
            await run_live_session(guard, music_guard)
            return
        except asyncio.CancelledError:
            raise
        except LiveConfigurationError:
            raise
        except Exception as exc:
            if asyncio.current_task().cancelling():
                raise asyncio.CancelledError from exc
            # Report nested frames and exception types without exposing credential-bearing exception messages.
            def report(error):
                print(type(error).__name__, flush=True)
                traceback.print_tb(error.__traceback__)
                for child in getattr(error, "exceptions", ()):
                    report(child)
                if error.__cause__ is not None:
                    report(error.__cause__)
            report(exc)
            print(f"Live session failed ({type(exc).__name__}); reconnecting in {delay}s", flush=True)
            await asyncio.sleep(delay)
            delay = min(delay * 2, 30)


class LiveConfigurationError(RuntimeError):
    pass


# Local MPV only: never change system volume for speech ducking.
SILENT_LIVE_ACTIONS = {"stop_music", "pause_music", "resume_music", "set_volume",
                       "volume_up", "volume_down", "mute", "unmute"}


def _mpv_command(path, command):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.settimeout(0.25)
        connection.connect(str(path))
        connection.sendall((json.dumps({"command": command, "request_id": 1}) + "\n").encode())
        with connection.makefile("rb") as stream:
            for line in stream:
                reply = json.loads(line)
                if reply.get("request_id") == 1:
                    if reply.get("error") != "success":
                        raise OSError("MPV IPC command failed")
                    return reply.get("data")
        raise OSError("MPV disconnected")


def _duck_music():
    state = Path(os.getenv("VOICE_STATE_DIR", "/tmp/arcot_voice_assistant"))
    try:
        if (state / "music.paused").exists():
            return None
        path = Path((state / "music.ipc").read_text().strip())
        if path.parent != state or not path.name.startswith("mpv-") or path.suffix != ".sock":
            return None
        volume = float(_mpv_command(path, ["get_property", "volume"]))
        _mpv_command(path, ["set_property", "volume", volume * 0.2])
        return path, volume
    except (OSError, ValueError, TypeError):
        return None


def _restore_music(ducked):
    if ducked is not None:
        path, volume = ducked
        try:
            _mpv_command(path, ["set_property", "volume", volume])
        except (OSError, ValueError, TypeError):
            pass  # Song may have ended or been replaced.


async def run_live_session(volume_guard=None, music_guard=None):
    import asyncio
    from google.genai import types
    from audio_runtime import LiveAudio, blocking_call, OUTPUT_BYTES

    key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_MODEL", "gemini-3.8-live").strip()
    if not key or key == "replace-with-your-key":
        raise LiveConfigurationError("Set GEMINI_API_KEY in .env")
    try:
        audio = LiveAudio()
    except Exception as exc:
        raise LiveConfigurationError(str(exc)) from exc
    client = genai.Client(api_key=key, vertexai=False,
                          http_options=types.HttpOptions(api_version="v1beta"))
    config = {
        "response_modalities": ["AUDIO"],
        "input_audio_transcription": {},
        "output_audio_transcription": {},
        "system_instruction": (
            "You are PINGO, a concise voice assistant developed by AlphaNumeric. "
            "Respond naturally in the user's language, including English, Hindi, Telugu and mixed speech. If background noise or a short ambiguous utterance is unclear, ask for clarification in the last clearly established language; do not switch languages based only on noise. For explicit supported actions, use the provided tools. "
            "Never claim an action succeeded unless the tool result confirms success. "
            + LIGHT_INSTRUCTIONS + " Do not retry failed lighting commands without a new user request. "
            "For quieter, decrease, reduce, lower or turn down use volume_down, never volume_up. "
            "For louder, increase or turn up use volume_up, never volume_down. "
            "Use set_volume only for an explicit absolute level, not a relative adjustment. "
            "Call the requested volume action once. If a tool result indicates duplicate or executed=false, do not retry or call another volume tool. On successful volume, mute, pause, resume or stop commands, do not speak a confirmation; finish the turn silently. Speak briefly if an action fails. "
            "Music tool success means a playback request was accepted, not verified audible playback. Execute each music request only once; never retry a duplicate or failed action without a new user request. "
            "Do not pretend to have live weather, navigation, alarms, reminders or recording tools. "
            "Do not execute a tool based on your own speech or background conversation. "
            "Keep spoken answers short unless the user requests detail. During music, follow explicit user commands only."
        ),
        "tools": [{"function_declarations": live_tool_declarations()}],
    }
    # Half-duplex by default: avoids feeding the speaker back into the microphone.
    # With headphones or verified AEC, set PINGO_FULL_DUPLEX=true for interruption.
    full_duplex = os.getenv("PINGO_FULL_DUPLEX", "false").lower() in {"1", "true", "yes"}
    speaking = asyncio.Event()
    # Increase audio buffer to prevent underflow (default 50 → 500)
    max_playback_chunks = max(100, min(2000, int(os.getenv("PINGO_PLAYBACK_MAX_CHUNKS", "500"))))
    audio_queue = asyncio.Queue(maxsize=max_playback_chunks)
    # Half-duplex echo guard: keep the mic silent briefly after playback so the
    # speaker's buffered tail is not heard by Gemini as a user interruption.
    echo_tail = max(0.0, float(os.getenv("PINGO_ECHO_TAIL_SECONDS", "0.6")))
    playback_state = {"last": 0.0}
    def mic_muted(now):
        return not full_duplex and (speaking.is_set() or now - playback_state["last"] < echo_tail)
    mic_queue = asyncio.Queue(maxsize=16)
    send_lock = asyncio.Lock()
    first_audio_at = None
    turn_done = asyncio.Event()
    turn_done.set()
    chunk_frames = 320

    diagnostics = os.getenv("PINGO_AUDIO_DIAGNOSTICS", "false").lower() in {"1", "true", "yes"}
    metrics = {}
    def observe(name, value):
        if diagnostics:
            count, total, peak = metrics.get(name, (0, 0.0, 0.0))
            metrics[name] = count + 1, total + value, max(peak, value)

    async def report_metrics():
        loop = asyncio.get_running_loop()
        deadline = loop.time() + 0.1
        last = loop.time()
        while True:
            await asyncio.sleep(max(0, deadline - loop.time()))
            now = loop.time()
            observe("loop_lag_ms", max(0, now - deadline) * 1000)
            deadline = now + 0.1
            if now - last >= 5:
                snapshot = dict(metrics)
                metrics.clear()
                summary = " ".join(f"{k}:n={n},avg={total/n:.1f},max={peak:.1f}" for k,(n,total,peak) in snapshot.items())
                await asyncio.to_thread(print, f"Audio diagnostics mic_q={mic_queue.qsize()} playback_q={audio_queue.qsize()} {summary}")
                last = now

    async def capture_audio():
        previous = time.monotonic()
        dropped = 0
        while True:
            data = await audio.read()
            now = time.monotonic()
            observe("capture_interval_ms", (now - previous) * 1000)
            previous = now
            if mic_muted(now):
                data = bytes(len(data))
            if mic_queue.full():
                mic_queue.get_nowait()
                observe("mic_dropped", 1)
                dropped += 1
                if not diagnostics and (dropped == 1 or dropped % 50 == 0):
                    print(f"Microphone backlog: {dropped} stale chunks dropped", flush=True)
            mic_queue.put_nowait((now, data))

    async def send_audio(session):
        while True:
            captured, data = await mic_queue.get()
            # Acquire the lock before draining additional chunks, so a stalled tool
            # response cannot leave a large private batch of stale audio.
            waiting = time.monotonic()
            async with send_lock:
                now = time.monotonic()
                observe("mic_lock_ms", (now - waiting) * 1000)
                if now - captured > 0.32:
                    observe("mic_stale", 1)
                    continue
                if not mic_queue.empty():
                    second_at, second = mic_queue.get_nowait()
                    if now - second_at <= 0.32:
                        data += second
                    else:
                        observe("mic_stale", 1)
                observe("mic_age_ms", (now - captured) * 1000)
                observe("batch_bytes", len(data))
                if mic_muted(time.monotonic()):
                    data = bytes(len(data))
                started = time.monotonic()
                await asyncio.wait_for(session.send_realtime_input(audio=types.Blob(
                    data=data, mime_type="audio/pcm;rate=16000")), timeout=5)
                observe("sdk_send_ms", (time.monotonic() - started) * 1000)

    generation = 0
    tool_tasks = set()
    tool_lock = asyncio.Lock()
    relative_volume_results = {}
    volume_guard = volume_guard if volume_guard is not None else RelativeVolumeGuard()
    volume_guard.seen.clear()  # Function IDs belong to the current session.
    music_guard = music_guard if music_guard is not None else {}
    music_call_ids = {}
    light_call_ids = {}
    silent_turn = False
    ducked = None
    duck_attempted = False

    # Increase audio buffer to prevent underflow
    # Default: 50, Increased: 500 to handle latency
    max_playback_chunks = max(100, min(2000, int(os.getenv("PINGO_PLAYBACK_MAX_CHUNKS", "500"))))

    async def handle_tools(session, calls, volume_results):
        nonlocal silent_turn
        results = []
        silent = bool(calls)
        for call in calls:
            async with tool_lock:
                blocked = None
                if call.name in {"volume_up", "volume_down"}:
                    blocked, previous = volume_guard.check(call.name, call.id, volume_results)
                    if blocked:
                        result = {"success": bool(previous and previous.get("success")),
                                  "duplicate": True, "executed": False,
                                  "message": "Repeated volume request ignored; do not retry."}
                        if previous and "volume" in previous:
                            result["volume"] = previous["volume"]
                        volume_guard.cache(call.id, result)
                    else:
                        result = await blocking_call(execute_live_tool, call.name, dict(call.args or {}))
                        volume_guard.remember(call.name, call.id, volume_results, result)
                elif call.name in {"play_music", "stop_music", "pause_music", "resume_music"}:
                    args = dict(call.args or {})
                    signature = (call.name, str(args.get("song", "")).strip().casefold(),
                                 args.get("provider", "youtube"))
                    now = time.monotonic()
                    previous = music_guard.get(signature)
                    if call.id and call.id in music_call_ids:
                        blocked, prior = "duplicate ID", music_call_ids[call.id]
                    elif previous and now - previous[0] < 5.0:
                        blocked, prior = "music cooldown", previous[1]
                    else:
                        prior = None
                    if blocked:
                        result = {**prior, "duplicate": True, "executed": False,
                                  "message": "Repeated music request ignored; do not retry."}
                    else:
                        result = await blocking_call(execute_live_tool, call.name, args)
                        if result.get("success"):
                            # A new playback state permits its corresponding next action.
                            reset = {"play_music": {"stop_music", "pause_music", "resume_music"},
                                     "stop_music": {"play_music", "pause_music", "resume_music"},
                                     "pause_music": {"resume_music"},
                                     "resume_music": {"pause_music"}}[call.name]
                            for old in list(music_guard):
                                if old[0] in reset:
                                    music_guard.pop(old, None)
                        music_guard[signature] = (time.monotonic(), result)
                        if len(music_guard) > 128:
                            music_guard.pop(next(iter(music_guard)))
                    if call.id:
                        music_call_ids[call.id] = result
                        if len(music_call_ids) > 256:
                            music_call_ids.pop(next(iter(music_call_ids)))
                elif call.name in LIGHT_TOOLS:
                    if call.id and call.id in light_call_ids:
                        blocked = "duplicate lighting ID"
                        result = {**light_call_ids[call.id], "duplicate": True, "executed": False}
                    else:
                        result = await blocking_call(execute_live_tool, call.name, dict(call.args or {}))
                        if call.id:
                            light_call_ids[call.id] = result
                            if len(light_call_ids) > 256:
                                light_call_ids.pop(next(iter(light_call_ids)))
                else:
                    result = await blocking_call(execute_live_tool, call.name, dict(call.args or {}))
            if blocked:
                print(f"Action: {call.name} — BLOCKED ({blocked})", flush=True)
            else:
                print(f"Action: {call.name} — {'OK' if result['success'] else 'failed'}", flush=True)
            silent = silent and call.name in SILENT_LIVE_ACTIONS and result["success"]
            results.append(types.FunctionResponse(name=call.name, id=call.id, response=result))
        if results:
            silent_turn = silent
            waiting = time.monotonic()
            async with send_lock:
                observe("tool_lock_ms", (time.monotonic()-waiting)*1000)
                started = time.monotonic()
                await asyncio.wait_for(session.send_tool_response(function_responses=results), timeout=5)
                observe("tool_send_ms", (time.monotonic()-started)*1000)

    async def capture_fleet_usage(metadata):
        try:
            await asyncio.to_thread(fleet_record_usage, model, metadata)
        except Exception as exc:
            print(f"Fleet usage recording failed: {type(exc).__name__}", flush=True)

    async def monitor_fleet_policy():
        # Explicitly managed devices fail closed when access is revoked or the server is unavailable.
        while True:
            await asyncio.sleep(15)
            result = await asyncio.to_thread(fleet_call, 'policy', {})
            if not result.get('gemini_enabled'):
                raise RuntimeError('Managed Gemini access is disabled')

    async def receive_audio(session, group):
        nonlocal generation, silent_turn, first_audio_at, relative_volume_results
        previous_audio = None
        user_text, pingo_text = [], []

        def flush_transcripts():
            # Transcriptions arrive as small fragments; print each side once per turn.
            if user_text:
                print(f"User: {''.join(user_text).strip()}", flush=True)
            if pingo_text:
                print(f"PINGO: {''.join(pingo_text).strip()}", flush=True)
            user_text.clear()
            pingo_text.clear()

        while True:
            received = False
            async for response in session.receive():
                received = True
                content = response.server_content
                if content:
                    if content.input_transcription and content.input_transcription.text:
                        user_text.append(content.input_transcription.text)
                    if content.output_transcription and content.output_transcription.text:
                        pingo_text.append(content.output_transcription.text)

                if content and content.interrupted:
                    flush_transcripts()
                    relative_volume_results = {}
                    silent_turn = False
                    generation += 1
                    observe("interruptions", 1)
                    observe("discarded_frames", audio_queue.qsize())
                    first_audio_at = None
                    while not audio_queue.empty():
                        audio_queue.get_nowait()
                    audio_queue.put_nowait((generation, None))
                    turn_done.set()
                    speaking.clear()
                if response.tool_call:
                    task = group.create_task(handle_tools(session, response.tool_call.function_calls, relative_volume_results))
                    tool_tasks.add(task)
                    task.add_done_callback(tool_tasks.discard)
                if response.data and not silent_turn and not (content and content.interrupted):
                    now = time.monotonic()
                    if previous_audio is not None:
                        observe("response_interval_ms", (now-previous_audio)*1000)
                    previous_audio = now
                    if not speaking.is_set():
                        first_audio_at = time.monotonic()
                    speaking.set()
                    turn_done.clear()
                    for offset in range(0, len(response.data), OUTPUT_BYTES):
                        # Never block the receiver behind playback: interruption must arrive promptly.
                        if audio_queue.full():
                            raise RuntimeError("Audio playback backlog exceeded limit")
                        audio_queue.put_nowait((generation, response.data[offset:offset + OUTPUT_BYTES]))
                if content and content.turn_complete:
                    flush_transcripts()
                    previous_audio = None
                    metadata = getattr(response, 'usage_metadata', None)
                    if fleet_configured() and metadata is not None:
                        group.create_task(capture_fleet_usage(metadata))
                    relative_volume_results = {}
                    silent_turn = False
                    turn_done.set()
            if not received:
                raise ConnectionError("Live session ended")

    async def play_audio():
        nonlocal ducked, duck_attempted, first_audio_at
        priming = True
        # Increase priming target to prevent underflow (3 → 10)
        target = max(5, min(20, int(os.getenv("PINGO_PLAYBACK_PRIME_CHUNKS", "10"))))
        while True:
            try:
                epoch, data = await asyncio.wait_for(audio_queue.get(), timeout=0.15)
            except asyncio.TimeoutError:
                priming = True
                if not turn_done.is_set():
                    observe("playback_starvation", 1)
                if turn_done.is_set():
                    speaking.clear()
                    if duck_attempted:
                        await blocking_call(_restore_music, ducked)
                        ducked = None
                        duck_attempted = False
                continue
            if epoch != generation:
                continue
            if data is None:
                priming = True
                observe("playback_flush", 1)
                await audio.flush()
                await blocking_call(_restore_music, ducked)
                ducked = None
                duck_attempted = False
            else:
                if priming:
                    deadline = time.monotonic() + 0.08
                    while (epoch == generation and not turn_done.is_set() and
                           audio_queue.qsize() + 1 < target and time.monotonic() < deadline):
                        await asyncio.sleep(0.005)
                    priming = False
                if epoch != generation:
                    continue
                if not duck_attempted:
                    duck_attempted = True
                    started = time.monotonic()
                    ducked = await blocking_call(_duck_music)
                    observe("music_duck_ms", (time.monotonic()-started)*1000)
                if epoch == generation:
                    started = time.monotonic()
                    await audio.write(data)
                    playback_state["last"] = time.monotonic()
                    observe("playback_write_ms", (time.monotonic()-started)*1000)
                    if first_audio_at is not None:
                        if diagnostics:
                            print(
                                f"First response audio submitted in "
                                f"{(time.monotonic() - first_audio_at)*1000:.0f} ms (local only)",
                                flush=True
                            )
                        first_audio_at = None

    try:
        if fleet_configured():
            policy = await asyncio.to_thread(fleet_call, 'policy', {})
            if not policy.get('gemini_enabled'):
                raise RuntimeError('Managed Gemini access is disabled')
        async with client.aio.live.connect(model=model, config=config) as session:
            await audio.start()
            print(f"PINGO AI connected: {model} (v1beta)", flush=True)
            print("Continuous listening — microphone audio is sent to Gemini. Ctrl+C to stop.", flush=True)
            async with asyncio.TaskGroup() as group:
                if fleet_configured():
                    group.create_task(monitor_fleet_policy())
                if diagnostics:
                    group.create_task(report_metrics())
                group.create_task(capture_audio())
                group.create_task(send_audio(session))
                group.create_task(receive_audio(session, group))
                group.create_task(play_audio())
    finally:
        try:
            await blocking_call(_restore_music, ducked)
        finally:
            try:
                await audio.close()
            finally:
                await client.aio.aclose()


if __name__ == "__main__":
    import asyncio
    import platform
    mode = os.getenv("PINGO_VOICE_MODE", "").strip().lower()
    mode = mode or "gemini_live"
    try:
        if mode == "gemini_live":
            asyncio.run(run_gemini_live())
        elif mode == "legacy":
            main()
        else:
            raise SystemExit("PINGO_VOICE_MODE must be gemini_live or legacy")
    except KeyboardInterrupt:
        print("\nStopping PINGO AI...")
    finally:
        if mode in {"gemini_live", "legacy"}:
            print("Stopping music playback...", flush=True)
            try:
                success, message = stop_song()
                if success:
                    print("Music stop request completed.")
                else:
                    print(f"Music stop warning: {message}")
            except Exception as exc:
                print(f"Music cleanup error: {exc}")
            print("PINGO stopped.")
