"""Local WiZ RGB transport. No cloud credentials or simulated state."""
import colorsys
import ipaddress
import json
import os
import socket
import threading

_lock = threading.Lock()


def exchange(method, params):
    address = os.getenv('WIZ_BULB_IP', '').strip()
    try:
        ip = ipaddress.IPv4Address(address)
    except ValueError as exc:
        raise RuntimeError('Configure WIZ_BULB_IP in the Raspberry Pi .env') from exc
    if not ip.is_private or ip.is_loopback or ip.is_unspecified or ip.is_multicast:
        raise RuntimeError('WIZ_BULB_IP must be a private LAN IPv4 address')
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.settimeout(1.5)
        sock.connect((str(ip), 38899))
        sock.send(json.dumps({'method': method, 'params': params}).encode())
        data = json.loads(sock.recv(8192))
    if not isinstance(data, dict) or data.get('method') != method or data.get('error') or not isinstance(data.get('result'), dict):
        raise RuntimeError('Unexpected response from WiZ bulb')
    return data['result']


# ---- WiZ colour model -------------------------------------------------------
# WiZ firmware does not render an arbitrary screen RGB faithfully: lighting all
# three colour LEDs at once shifts the hue (e.g. a deep blue turns cyan). Like
# pywizlight (used by Home Assistant), vivid colours are sent as their pure hue
# using at most two colour channels. RGB-only WiZ bulbs (e.g. ESP25_SHRGB_01)
# ignore the separate white level, so whites use the bulb's native colour
# temperature instead of an RGB imitation.
WHITE_KELVIN = 4200
WARM_K, COOL_K = 2200, 6500
WARM_RGB, NEUTRAL_RGB, COOL_RGB = (255, 147, 41), (255, 236, 214), (190, 214, 255)


def to_wiz(r, g, b):
    """Screen RGB -> setPilot colour params."""
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    if s < 0.08:  # (near) white or grey: native white
        return {'temp': WHITE_KELVIN}
    if s >= 0.5:  # vivid: pure hue on at most two channels
        rgb = colorsys.hsv_to_rgb(h, 1, 1)
    else:  # pastel: let the bulb mix it, at full scale (brightness is separate)
        rgb = colorsys.hsv_to_rgb(h, s, 1)
    return dict(zip(('r', 'g', 'b'), (round(x * 255) for x in rgb)), c=0, w=0)


def kelvin_rgb(kelvin):
    """Approximate on-screen colour of a WiZ white temperature."""
    t = min(1, max(0, (kelvin - WARM_K) / (COOL_K - WARM_K)))
    a, b, u = (WARM_RGB, NEUTRAL_RGB, t * 2) if t < .5 else (NEUTRAL_RGB, COOL_RGB, (t - .5) * 2)
    return tuple(round(x + (y - x) * u) for x, y in zip(a, b))


def from_wiz(result):
    """getPilot colour fields -> screen RGB for display."""
    rgb = [result.get(k) for k in ('r', 'g', 'b')]
    if all(type(v) is int and 0 <= v <= 255 for v in rgb) and any(rgb):
        return tuple(rgb)
    temp = result.get('temp')
    if type(temp) is int and temp > 0:
        return kelvin_rgb(temp)
    return None


def integer(data, key, maximum=255):
    value = data.get(key)
    if type(value) is not int or not 0 <= value <= maximum:
        raise ValueError(f'{key} must be an integer from 0 to {maximum}')
    return value


def control(action, data):
    if action == 'rgb':
        rgb = [integer(data, key) for key in ('r', 'g', 'b')]
        if not any(rgb):
            raise ValueError('Black emits no light; use Off instead')
        params = {**to_wiz(*rgb), 'state': True}
    elif action in ('on', 'off'):
        params = {'state': action == 'on'}
    elif action == 'temp':
        params = {'state': True, 'temp': integer(data, 'kelvin', COOL_K)}
        if params['temp'] < WARM_K:
            raise ValueError(f'kelvin must be from {WARM_K} to {COOL_K}')
    elif action == 'brightness':
        brightness = integer(data, 'brightness')
        params = {'state': False} if brightness == 0 else {'state': True, 'dimming': max(10, round(brightness * 100 / 255))}
    elif action == 'status':
        params = None
    else:
        raise ValueError('Unknown lighting action')
    with _lock:
        if params is not None:
            result = exchange('setPilot', params)
            if result.get('success') is not True:
                raise RuntimeError('Bulb did not acknowledge the command')
            return {'success': True, 'message': 'Bulb acknowledged command'}
        result = exchange('getPilot', {})
    if type(result.get('state')) is not bool:
        raise RuntimeError('Bulb returned no power state')
    status = {'success': True, 'online': True, 'is_on': result['state']}
    dimming = result.get('dimming')
    if type(dimming) is int and 0 <= dimming <= 100:
        status['brightness'] = round(dimming * 255 / 100)
    temp = result.get('temp')
    if type(temp) is int and WARM_K <= temp <= 10000 and not any(result.get(k) for k in ('r', 'g', 'b')):
        status['temp'] = temp
    colour = from_wiz(result)
    if colour is not None:
        status.update(r=colour[0], g=colour[1], b=colour[2])
    return status
