"""Run on each Pi alongside the existing voice process; one agent per device."""
import os
import time
from dotenv import load_dotenv
load_dotenv()
from music.bulb import control
from music.fleet_client import configured, call, flush_usage


def report():
    try:
        return control('status', {})
    except (OSError, ValueError, RuntimeError):
        return {'online': False, 'error': 'Local WiZ bulb did not respond'}


def main():
    if not configured():
        raise SystemExit('Set PINGO_FLEET_URL, BOLLARD_ID and DEVICE_TOKEN in .env')
    completed = {}
    while True:
        try:
            result = call('sync', {'reported': report()})
            command = result.get('command')
            version = result['version']
            if command:
                if version not in completed:
                    try:
                        control(command['action'], command)
                        failure = ''
                    except (OSError, ValueError, RuntimeError):
                        failure = 'Bulb command failed; verify local WiZ connection.'
                    completed = {version: failure}
                call('sync', {'reported': report(), 'ack': version, 'command_error': completed[version]})
            flush_usage(limit=3)
        except Exception as exc:
            print('Fleet sync failed:', type(exc).__name__, flush=True)
        time.sleep(max(0.5, float(os.getenv('FLEET_SYNC_SECONDS', '1'))))


if __name__ == '__main__':
    main()
