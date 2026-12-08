"""Language-independent light tool adapter; no audio or music dependencies."""
import os
import requests

# Exact aliases for common spoken colors. Other shades use the RGB tool.
COLORS = {}
for rgb, aliases in [
    ((255,0,0), 'red|लाल|लाल रंग|laal|lal|ఎరుపు|ఎర్ర|ఎర్ర రంగు|erupu|erra|రెడ్'),
    ((0,255,0), 'green|हरा|हरी|हरे|हरा रंग|hara|hari|ఆకుపచ్చ|పచ్చ|పచ్చ రంగు|akupaccha|akupacha|pacha|గ్రీన్'),
    ((0,0,255), 'blue|नीला|नीली|नीले|neela|nila|నీలం|నీలి|నీలి రంగు|neelam|నీలం రంగు|బ్లూ'),
    ((255,255,0), 'yellow|पीला|पीली|peela|పసుపు|పసుపు రంగు|pasupu|ఎల్లో'),
    ((128,0,128), 'purple|बैंगनी|baingani|ఊదా|ఊదా రంగు|ooda|పర్పుల్'),
    ((255,128,0), 'orange|नारंगी|narangi|నారింజ|నారింజ రంగు|narimja|ఆరెంజ్'),
    ((255,255,255), 'white|सफेद|सफ़ेद|safed|తెలుపు|తెల్ల|telupu|వైట్'),
    ((255,192,203), 'pink|गुलाबी|gulabi|గులాబీ|గులాబి|gulabi|పింక్'),
    ((0,255,255), 'cyan|सायन|సయాన్'),
]:
    for alias in aliases.split('|'):
        COLORS[alias.casefold()] = rgb

LIGHT_TOOLS = {'set_light_color', 'set_light_named_color', 'set_light_power', 'set_light_brightness'}
LIGHT_INSTRUCTIONS = (
    'Understand English, Hindi and Telugu, including mixed-language commands and transliterated words. '
    'For an explicit bulb/light color request call set_light_named_color for common colors red, green, blue, yellow, purple, orange, white, pink or cyan, preferably passing the canonical English name. '
    'For other shades call set_light_color with RGB integers. Examples: "Pingo, change the light to red", '
    '"पिंगो, लाइट का रंग लाल कर दो", "పింగో, లైట్ రంగు ఎరుపుగా మార్చు" all mean red. '
    '"लाइट हरी कर दो", "లైట్ ఆకుపచ్చగా మార్చు", "light green cheyyi" mean green. '
    '"लाइट बंद करो" and "లైట్ ఆఫ్ చేయి" mean set_light_power off, not stop music. '
    '"लाइट की ब्राइटनेस 50 प्रतिशत करो" and "లైట్ వెలుతురు 50 శాతం పెట్టు" mean set_light_brightness 50. '
    'Do not use lighting tools for general questions about colors or for speaker volume. '
    'For black, clarify or turn off only if the user clearly asks for darkness. '
    'For a supported explicit command use the corresponding tool once; do not claim success without its result. '
    'Respond in the user’s language. If the intended color is unclear, ask rather than guess.'
)


def whole(value, maximum):
    # JSON/SDK may decode integral numbers as floats; never accept bool or strings.
    if type(value) is int and 0 <= value <= maximum:
        return value
    if type(value) is float and 0 <= value <= maximum and value.is_integer():
        return int(value)
    raise ValueError('Invalid numeric lighting argument')


def light_request(name, args):
    if name == 'set_light_named_color':
        color = args.get('color')
        rgb = COLORS.get(color.strip().casefold()) if isinstance(color, str) else None
        if rgb is None:
            raise ValueError('Unsupported named color; use explicit RGB for other shades')
        return 'rgb', dict(zip(('r','g','b'), rgb))
    if name == 'set_light_color':
        rgb = {k: whole(args.get(k), 255) for k in ('r','g','b')}
        if not any(rgb.values()):
            raise ValueError('Black emits no light; use power off')
        return 'rgb', rgb
    if name == 'set_light_power':
        if type(args.get('on')) is not bool:
            raise ValueError('Invalid light power')
        return ('on' if args['on'] else 'off'), {}
    if name == 'set_light_brightness':
        return 'brightness', {'brightness': round(whole(args.get('percent'), 100)*255/100)}
    raise ValueError('Unsupported lighting action')


def execute_light_tool(name, args, base_url):
    token = os.getenv('PINGO_LIGHT_TOKEN', '')
    if len(token) < 32:
        return {'success': False, 'error': 'Lighting token not configured'}
    try:
        action, payload = light_request(name, args)
    except ValueError as exc:
        return {'success': False, 'error': str(exc)}
    try:
        response = requests.post(f'{base_url.rstrip("/")}/api/device/bulb/{action}/', json=payload,
                                 headers={'Authorization': f'Bearer {token}'}, timeout=6)
        data = response.json()
        if not isinstance(data, dict):
            raise ValueError('Invalid response')
        if response.ok and data.get('success') is True:
            return {'success': True, 'message': data.get('message', 'Bulb acknowledged command')}
        return {'success': False, 'error': data.get('error', 'Lighting request failed')}
    except (requests.RequestException, ValueError):
        return {'success': False, 'error': 'Lighting backend unavailable or invalid response'}
