# Pingo + Bollard lighting integration

## Scope
Both original projects are included. Pingo Gemini Live and the new `/lighting` React page use the same authenticated Django `/api/device/bulb/` routes. No original account, fleet, music, audio or AI endpoints were replaced. The supplied frontend requires a separate original Bollard server for login, registration, fleet and existing dashboard functions; that server was not supplied. The dedicated lighting page does not require that server. The existing dashboard controls still use their original API, not the local Pingo bulb.

## 1. Confirm the bulb
This implementation targets Philips Smart LED **WiZ connected** RGB bulbs supporting unsigned local UDP JSON on port 38899. Philips Hue, Matter-only devices and firmware requiring signed UDP are not supported by this adapter. Check the exact model and app used to pair it. In WiZ enable local communication if available. Find the bulb IP in the router DHCP client list or WiZ device information and reserve its address. Keep the Raspberry Pi and bulb on the same LAN without client isolation.

## 2. Raspberry Pi backend
From the extracted directory on the Pi:

```bash
cd Pingo_AI_Raspberry_Pi-main
# If already installed, preserve your working .env and audio settings.
# Otherwise follow the original README and deploy/install.sh.
source .venv/bin/activate
python -c 'import secrets; print(secrets.token_hex(32))'
```

Add the following to the existing `.env` (replace placeholders, never publish the token):

```dotenv
WIZ_BULB_IP=YOUR_BULB_LAN_IP
PINGO_LIGHT_TOKEN=YOUR_GENERATED_TOKEN
LOCAL_DJANGO_BASE_URL=http://127.0.0.1:8000
PINGO_VOICE_MODE=gemini_live
```

Keep your working Gemini key/model and audio configuration. If running manually and the existing Django service is stopped:

```bash
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

If already using the installed service, instead restart it with `systemctl --user restart arcot-django.service` (verify its working directory points to your updated project). Do not run two servers on port 8000. Restart the voice assistant/service after changing the environment. Manual voice command in a second terminal in the backend folder:

```bash
source .venv/bin/activate
python voice_assistant.py
```

## 3. Test the backend on the Pi
```bash
read -rs -p 'Lighting token: ' LIGHT_TOKEN; echo
curl -sS -H "Authorization: Bearer $LIGHT_TOKEN" http://127.0.0.1:8000/api/device/bulb/status/
curl -sS -X POST -H "Authorization: Bearer $LIGHT_TOKEN" -H 'Content-Type: application/json' -d '{"r":255,"g":0,"b":0}' http://127.0.0.1:8000/api/device/bulb/rgb/
unset LIGHT_TOKEN
```

Success means the bulb acknowledged the command; verify actual light visually. Status reads real bulb data, not cached requested values. White/scene modes may not report RGB. WiZ minimum nonzero brightness is clamped to 10%; zero turns off.

## 4. Frontend on Mac/Windows
Keep Django bound to loopback. From the laptop, create an SSH tunnel (substitute actual Pi user and IP):

```bash
ssh -N -L 8000:127.0.0.1:8000 alpha@YOUR_PI_IP
```

In a second terminal, enter the extracted `Bollard-frontend-main` folder. Use Node >=22.12 and npm >=10, as required by the original frontend.

```bash
npm ci
npm run dev -- --host 127.0.0.1
```

Open `http://localhost:5173/lighting`, enter the lighting token and connect. No token is embedded in the frontend build or persisted in browser storage. If you need the original Bollard dashboard as well, create frontend `.env` from `.env.example`, configure `VITE_API_PROXY_TARGET` to the original Bollard server and keep `VITE_PINGO_PROXY_TARGET=http://127.0.0.1:8000`. If port 8000 is already occupied on the laptop, use an alternate tunnel port (e.g. 8002) and update VITE_PINGO_PROXY_TARGET accordingly. Do not expose the Vite dev server or unauthenticated legacy music endpoints to the internet. For production deploy a HTTPS reverse proxy mapping `/pingo-api/` to Pingo `/api/` and preserving Authorization, plus existing `/api/` mapping to the original server. The lighting page is single-device administrator access, not fleet-scoped account access.

## 5. Acceptance checklist
- Voice: “Pingo, change the light to red”, then green, blue, purple, turn off, turn on, set light brightness to 50 percent.
- Web: preset and custom RGB, power and brightness. Voice changes should appear in reported status on the next successful three-second poll; color/brightness picker is a draft and is separate from actual reported values.
- Disconnect bulb or disable local communication; API should return failure, not pretend success.
- Verify music playback, interruption, speaker volume and Q&A against your existing setup. No changes were made to these implementations. The Gemini Live mode in the supplied source explicitly states that weather/navigation/alarm/reminder/recording tools are unavailable; this integration does not implement those unrelated features.

## Validation and changed files
Python compilation and five mocked transport/control unit tests passed (`python -m unittest music.test_bulb -v`). Django is not installed in the validation environment, so HTTP integration and physical hardware were not tested. npm dependencies were not cached; frontend build/test not verified. Run `npm run build` and `npm test` after installing dependencies. Existing lockfile unchanged.

Backend: `.env.example`, `backend/urls.py`, `voice_assistant.py`; new `music/bulb.py`, `music/bulb_views.py`, `music/test_bulb.py`. Frontend: `.env.example`, `vite.config.ts`, `src/App.tsx`; new `src/pages/PingoLightPage.tsx`. No real credentials included.

## 6. Multilingual update and re-audit
Use `PINGO_VOICE_MODE=gemini_live` (the default). The existing legacy STT/TTS mode was not extended with lighting actions. Gemini Live retains the existing audio pipeline and automatically handles language selection; explicit lighting instructions now cover English, Hindi, Telugu and mixed-language speech. Common names map to exact RGB values on the Python side; arbitrary shades use the existing RGB tool. Duplicate lighting function-call IDs are suppressed within a Live session. No extra speech-to-text stage was added. The frontend keeps command failures separate from status-poll failures.

Try these actual spoken commands on the Pi after confirming the web page can control the bulb:

| English | Hindi | Telugu | Expected |
|---|---|---|---|
| Pingo, change the light to red | पिंगो, लाइट का रंग लाल कर दो | పింగో, లైట్ రంగు ఎరుపుగా మార్చు | Red |
| Pingo, change the light to green | पिंगो, लाइट हरी कर दो | పింగో, లైట్ ఆకుపచ్చగా మార్చు | Green |
| Pingo, change the light to blue | पिंगो, लाइट नीली कर दो | పింగో, లైట్ నీలం రంగులోకి మార్చు | Blue |
| Pingo, turn off the light | पिंगो, लाइट बंद करो | పింగో, లైట్ ఆఫ్ చేయి | Off |
| Pingo, turn on the light | पिंगो, लाइट चालू करो | పింగో, లైట్ ఆన్ చేయి | On |
| Pingo, set light brightness to 50 percent | पिंगो, लाइट की ब्राइटनेस 50 प्रतिशत करो | పింగో, లైట్ వెలుతురు 50 శాతం పెట్టు | Approx. 50% |

Also test mixed language: “Pingo, light green cheyyi”, “Pingo, light red kar do”. Test a general question about red without changing the bulb, speaker volume separately, and existing music commands. Check the reported website RGB after each voice command. These are acceptance steps, not results of a hardware test.

Repeat automated checks from the backend directory:

```bash
python -m unittest music.test_bulb music.test_light_voice -v
python manage.py check
```

Re-audit results: 14 unit tests passed (5 original lighting tests and 9 new voice-adapter tests). Python source compilation passed. Original archive comparison: 69 frontend and 28 backend original files unchanged byte-for-byte; only the three original integration files per project differ, no original files missing. New changes compared with the first integrated ZIP: `voice_assistant.py`, `music/light_voice.py`, `music/test_light_voice.py`, `src/pages/PingoLightPage.tsx`, `SETUP.md`. The npm offline install failed because dependencies are missing from cache; Django is unavailable in the audit environment. Therefore actual Django HTTP routing, frontend build/browser tests, Gemini API sessions, physical bulb, and existing audio/music features have not been verified end-to-end. The frontend still needs the original account/fleet backend for its old dashboard. The model name, credentials and hardware setup were not changed. Existing Live source does not implement weather, navigation, alarm, reminder or recording tools or a deterministic wake-word gate; those are not added by this lighting-only update.
