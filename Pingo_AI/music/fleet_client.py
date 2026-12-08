"""Optional device-side fleet transport and durable usage outbox (no audio content)."""
import json
import os
import tempfile
import uuid
from pathlib import Path
from urllib.parse import urlparse

import requests


def configured():
    return bool(os.getenv('PINGO_FLEET_URL') and os.getenv('BOLLARD_ID') and os.getenv('DEVICE_TOKEN'))


def call(action, payload):
    base = os.environ['PINGO_FLEET_URL'].rstrip('/')
    parsed = urlparse(base)
    if parsed.scheme != 'https' and not (parsed.scheme == 'http' and parsed.hostname in ('127.0.0.1', 'localhost', '::1')):
        raise RuntimeError('Fleet URL must use HTTPS, except for loopback development')
    ident = os.environ['BOLLARD_ID']
    if not ident.startswith('BLD-') or not ident[4:].isalnum():
        raise RuntimeError('Invalid BOLLARD_ID')
    response = requests.post(f'{base}/api/management/devices/{ident}/{action}/', json=payload,
        headers={'Authorization': 'Bearer '+os.environ['DEVICE_TOKEN']}, timeout=5, allow_redirects=False)
    response.raise_for_status()
    if response.status_code != 200:
        raise RuntimeError('Unexpected fleet response')
    return response.json()


def outbox():
    ident = os.environ['BOLLARD_ID']
    if not ident.startswith('BLD-') or not ident[4:].isalnum():
        raise RuntimeError('Invalid BOLLARD_ID')
    directory = Path(os.getenv('PINGO_FLEET_OUTBOX', str(Path.home()/'.local/state/pingo-fleet'))) / ident
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    return directory


def record_usage(model, metadata):
    if not configured() or metadata is None:
        return
    # Count reported input/output plus separate thinking tokens; this is not invoice accounting.
    total = getattr(metadata, 'total_token_count', None)
    if type(total) is not int or total < 0:
        return
    thoughts = getattr(metadata, 'thoughts_token_count', None) or 0
    tokens = total + max(0, int(thoughts))
    event_id = str(uuid.uuid4())
    raw = metadata.model_dump(mode='json', exclude_none=True) if hasattr(metadata, 'model_dump') else {'total_token_count':total,'thoughts_token_count':thoughts}
    directory = outbox()
    # Atomic rename means the agent never reads a partially written event.
    fd, temporary = tempfile.mkstemp(dir=directory, prefix='.event-')
    try:
        with os.fdopen(fd, 'w') as stream:
            json.dump({'event_id':event_id,'model':str(model),'tokens':tokens,'metadata':raw}, stream)
        os.replace(temporary, directory/(event_id+'.json'))
    finally:
        if os.path.exists(temporary): os.unlink(temporary)


def flush_usage(limit=20):
    for path in sorted(outbox().glob('*.json'))[:limit]:
        event = json.loads(path.read_text())
        call('usage', event)
        path.unlink()
