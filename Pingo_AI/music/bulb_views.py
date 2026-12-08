import hmac
import json
import os
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from .bulb import control


@csrf_exempt  # Explicit non-cookie bearer token required for every request.
def bulb_api(request, action):
    token = os.getenv('PINGO_LIGHT_TOKEN', '')
    if len(token) < 32:
        return JsonResponse({'success': False, 'error': 'Configure a lighting token of at least 32 characters'}, status=503)
    supplied = request.headers.get('Authorization', '')
    if not hmac.compare_digest(supplied.encode(), ('Bearer ' + token).encode()):
        return JsonResponse({'success': False, 'error': 'Invalid lighting token'}, status=401)
    if action not in ('status', 'rgb', 'on', 'off', 'brightness', 'temp'):
        return JsonResponse({'success': False, 'error': 'Unknown action'}, status=404)
    if request.method != ('GET' if action == 'status' else 'POST'):
        return JsonResponse({'success': False, 'error': 'Method not allowed'}, status=405)
    try:
        if len(request.body) > 2048:
            raise ValueError('Request too large')
        data = json.loads(request.body) if request.body else {}
        if not isinstance(data, dict):
            raise ValueError('Expected a JSON object')
        return JsonResponse(control(action, data))
    except ValueError as exc:
        return JsonResponse({'success': False, 'error': str(exc)}, status=400)
    except (OSError, RuntimeError) as exc:
        return JsonResponse({'success': False, 'error': str(exc), 'online': False}, status=503)
