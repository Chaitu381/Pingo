"""Session-authenticated fleet API; device credentials are separate from user sessions."""
import hashlib
import hmac
import json
import secrets
import uuid
from datetime import timedelta
from decimal import Decimal, InvalidOperation
from functools import wraps

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.db.models import Sum, Count, Q
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie
from .models import Bollard, UsageEvent

User = get_user_model()

class InputError(ValueError):
    pass


def error(message, status=400):
    return JsonResponse({'error': message}, status=status)


def role(user):
    if user.is_staff or user.is_superuser:
        return 'admin'
    return 'viewer' if user.groups.filter(name='Bollard Viewer').exists() else 'user'


def identity(user):
    return {'id': user.pk, 'email': user.email or user.username, 'role': role(user)}


def body(request):
    if len(request.body) > 65536:
        raise InputError('Request too large')
    try:
        value = json.loads(request.body or b'{}')
    except (ValueError, UnicodeError):
        raise InputError('Invalid JSON')
    if not isinstance(value, dict):
        raise InputError('Expected a JSON object')
    return value


def endpoint(*methods, admin=False, authenticated=True):
    def decorator(fn):
        @wraps(fn)
        def wrapped(request, *args, **kwargs):
            if request.method not in methods:
                return error('Method not allowed', 405)
            if authenticated and not request.user.is_authenticated:
                return error('Sign in required', 401)
            if admin and role(request.user) != 'admin':
                return error('Administrator permission required', 403)
            try:
                return fn(request, *args, **kwargs)
            except InputError as exc:
                return error(str(exc))
            except ValidationError as exc:
                return error(' '.join(exc.messages))
            except IntegrityError:
                return error('A record with this identifier already exists, or a concurrent write conflicted.', 409)
        return wrapped
    return decorator


def text(value, label, maxlen=120, optional=False):
    if not isinstance(value, str) or len(value.strip()) > maxlen or (not optional and not value.strip()):
        raise InputError(f'Invalid {label}')
    return value.strip()


def number(value, label, max_value=1_000_000_000):
    if type(value) is not int or not 0 <= value <= max_value:
        raise InputError(f'Invalid {label}')
    return value


def money(value, label, places, maximum):
    if value is None or value == '':
        return None
    try:
        n = Decimal(str(value))
        if not n.is_finite() or not 0 <= n <= maximum or n != n.quantize(Decimal(10) ** -places):
            raise ValueError()
        return n
    except (InvalidOperation, ValueError):
        raise InputError(f'Invalid {label}')


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def scope(user):
    qs = Bollard.objects.all()
    return qs if role(user) == 'admin' else qs.filter(members=user)


def month_start():
    return timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def summary(b):
    stats = b.usage_events.filter(recorded_at__gte=month_start()).aggregate(tokens=Sum('tokens'), cost=Sum('estimated_usd'), events=Count('pk'), unpriced=Count('pk', filter=Q(estimated_usd__isnull=True)))
    cost = str(stats['cost']) if stats['cost'] is not None and not stats['unpriced'] else None
    return {'tokens': stats['tokens'] or 0, 'estimated_usd': cost, 'events': stats['events'], 'unpriced_events': stats['unpriced']}


def serialize(b, admin=False):
    result = {'id': b.public_id, 'name': b.name, 'location': b.location, 'device_id': b.device_id,
              'online': bool(b.last_seen and b.last_seen >= timezone.now()-timedelta(seconds=20)),
              'last_seen': b.last_seen, 'reported': b.reported, 'pending': b.command_version > b.acknowledged_version,
              'command_error': b.command_error, 'gemini_enabled': b.gemini_enabled,
              'monthly_budget': str(b.monthly_budget) if b.monthly_budget is not None else None,
              'usage': summary(b)}
    if admin:
        result.update(rate_per_million=str(b.rate_per_million) if b.rate_per_million is not None else None,
                      member_ids=list(b.members.values_list('id', flat=True)))
    return result


@ensure_csrf_cookie
@endpoint('GET', authenticated=False)
def session(request):
    return JsonResponse({'user': identity(request.user) if request.user.is_authenticated else None})


@endpoint('POST', authenticated=False)
def sign_in(request):
    data = body(request)
    email = text(data.get('email'), 'email', 254).lower()
    text(data.get('password'), 'password', 1024)
    # Django's standard user model has a unique username; bootstrap admin may use username or email.
    matches = list(User.objects.filter(email__iexact=email).values_list('username', flat=True)[:2])
    if len(matches) > 1:
        return error('Invalid credentials', 401)
    user = authenticate(request, username=matches[0] if matches else email, password=data['password'])
    if user is None:
        return error('Invalid credentials', 401)
    login(request, user)
    return JsonResponse({'user': identity(user)})


@endpoint('POST')
def sign_out(request):
    logout(request)
    return JsonResponse({'ok': True})


@endpoint('GET', 'POST')
def bollards(request):
    admin = role(request.user) == 'admin'
    if request.method == 'GET':
        return JsonResponse({'bollards': [serialize(b, admin) for b in scope(request.user).order_by('public_id')]})
    if not admin:
        return error('Administrator permission required', 403)
    data = body(request)
    token = secrets.token_urlsafe(32)
    b = Bollard.objects.create(public_id='BLD-'+uuid.uuid4().hex[:16].upper(),
        name=text(data.get('name'), 'name'), location=text(data.get('location', ''), 'location', 160, True),
        device_id=text(data.get('device_id'), 'Raspberry Pi ID'), token_hash=digest(token))
    return JsonResponse({'bollard': serialize(b, True), 'device_token': token}, status=201)


@endpoint('PATCH', admin=True)
def configure(request, bollard_id):
    data = body(request)
    with transaction.atomic():
        b = Bollard.objects.select_for_update().filter(public_id=bollard_id).first()
        if b is None:
            return error('Bollard not found', 404)
        if 'name' in data: b.name = text(data['name'], 'name')
        if 'location' in data: b.location = text(data['location'], 'location', 160, True)
        if 'gemini_enabled' in data:
            if type(data['gemini_enabled']) is not bool: raise InputError('Invalid Gemini state')
            b.gemini_enabled = data['gemini_enabled']
        if 'rate_per_million' in data: b.rate_per_million = money(data['rate_per_million'], 'USD rate', 6, 999999)
        if 'monthly_budget' in data: b.monthly_budget = money(data['monthly_budget'], 'monthly budget', 2, 9999999999)
        if 'member_ids' in data:
            ids = data['member_ids']
            if not isinstance(ids, list) or len(ids) > 500 or any(type(i) is not int for i in ids): raise InputError('Invalid member IDs')
            members = User.objects.filter(id__in=ids, is_staff=False, is_superuser=False, is_active=True)
            if members.count() != len(set(ids)): raise InputError('Unknown or inactive member')
            b.members.set(members)
        b.save()
    return JsonResponse({'bollard': serialize(b, True)})


@endpoint('POST', admin=True)
def rotate_token(request, bollard_id):
    token = secrets.token_urlsafe(32)
    with transaction.atomic():
        b = Bollard.objects.select_for_update().filter(public_id=bollard_id).first()
        if b is None: return error('Bollard not found', 404)
        b.token_hash = digest(token)
        b.last_seen = None
        b.reported = {}
        # Cancel a pending command when provisioning credentials again.
        b.acknowledged_version = b.command_version
        b.command_error = 'Credentials rotated; pending command cancelled.'
        b.save()
    return JsonResponse({'device_token': token})


def validate_command(data):
    action = data.get('action')
    if action in ('on','off'): return {'action': action}
    if action == 'rgb':
        rgb = {k: number(data.get(k), k, 255) for k in ('r','g','b')}
        if not any(rgb.values()): raise InputError('Use Off for black')
        return {'action': action, **rgb}
    if action == 'brightness': return {'action': action, 'brightness': number(data.get('brightness'), 'brightness', 255)}
    if action == 'temp':
        kelvin = number(data.get('kelvin'), 'colour temperature', 6500)
        if kelvin < 2200: raise InputError('Invalid colour temperature')
        return {'action': action, 'kelvin': kelvin}
    raise InputError('Unsupported lighting command')


@endpoint('POST')
def light(request, bollard_id):
    if role(request.user) == 'viewer': return error('View-only account', 403)
    cmd = validate_command(body(request))
    with transaction.atomic():
        b = scope(request.user).select_for_update().filter(public_id=bollard_id).first()
        if b is None: return error('Bollard not found', 404)
        if not b.last_seen or b.last_seen < timezone.now()-timedelta(seconds=20): return error('Bollard agent is offline', 409)
        if b.command_version > b.acknowledged_version: return error('Wait for the pending command', 409)
        # Compare-and-set also protects the SQLite deployment (select_for_update is a no-op there).
        updated = Bollard.objects.filter(pk=b.pk, command_version=b.command_version, acknowledged_version=b.acknowledged_version).update(command=cmd, command_version=b.command_version+1, command_error='')
        if not updated: return error('A command is already pending', 409)
    return JsonResponse({'ok': True, 'pending': True}, status=202)


@endpoint('GET','POST', admin=True)
def users(request):
    if request.method == 'GET':
        return JsonResponse({'users': [identity(u) for u in User.objects.filter(is_active=True).order_by('email')]})
    data = body(request)
    email = text(data.get('email'), 'email', 150).lower()
    validate_email(email)
    password = data.get('password')
    if not isinstance(password, str) or len(password) > 1024: raise InputError('Invalid password')
    account_role = data.get('role', 'user')
    if account_role not in ('user','viewer'): raise InputError('Only user and viewer accounts can be created here')
    if User.objects.filter(Q(email__iexact=email) | Q(username__iexact=email)).exists(): return error('Account already exists',409)
    u = User(username=email, email=email)
    validate_password(password, u)
    with transaction.atomic():
        u.set_password(password); u.save()
        if account_role == 'viewer': u.groups.add(Group.objects.get_or_create(name='Bollard Viewer')[0])
    return JsonResponse({'user': identity(u)}, status=201)


def device(request, bollard_id):
    b = Bollard.objects.filter(public_id=bollard_id).first()
    auth = request.headers.get('Authorization', '')
    if not b or not auth.startswith('Bearer ') or len(auth) > 200 or not hmac.compare_digest(b.token_hash, digest(auth[7:])):
        return None
    return b


def clean_report(data):
    if not isinstance(data, dict): raise InputError('Invalid hardware report')
    result = {'online': data.get('online') is True}
    if type(data.get('is_on')) is bool: result['is_on'] = data['is_on']
    for key in ('r','g','b','brightness'):
        if key in data: result[key] = number(data[key], key, 255)
    if 'temp' in data: result['temp'] = number(data['temp'], 'colour temperature', 10000)
    if 'error' in data: result['error'] = text(data['error'], 'hardware error', 200, True)
    return result


@csrf_exempt  # Only the separate, per-device bearer credential is accepted.
@endpoint('POST', authenticated=False)
def sync(request, bollard_id):
    data = body(request)
    with transaction.atomic():
        b = device(request, bollard_id)
        if b is None: return error('Invalid device credential', 401)
        fields = {'last_seen': timezone.now()}
        if 'reported' in data: fields['reported'] = clean_report(data['reported'])
        if 'ack' in data:
            ack = number(data['ack'], 'command version')
            if ack == b.command_version and ack > b.acknowledged_version:
                fields.update(acknowledged_version=ack, command_error=text(data.get('command_error',''), 'command error',200,True))
        # Never overwrite unrelated configuration or command fields with stale agent state.
        updated = Bollard.objects.filter(pk=b.pk, token_hash=b.token_hash, command_version=b.command_version, acknowledged_version=b.acknowledged_version).update(**fields)
        if not updated: return error('Concurrent state change; retry sync',409)
        b.refresh_from_db()
    return JsonResponse({'command': b.command if b.command_version > b.acknowledged_version else None,
        'version': b.command_version, 'gemini_enabled': b.gemini_enabled, 'usage': summary(b)})


@csrf_exempt
@endpoint('POST', authenticated=False)
def policy(request, bollard_id):
    b = device(request, bollard_id)
    if b is None: return error('Invalid device credential',401)
    return JsonResponse({'gemini_enabled': b.gemini_enabled})


@csrf_exempt
@endpoint('POST', authenticated=False)
def usage(request, bollard_id):
    b = device(request, bollard_id)
    if b is None: return error('Invalid device credential',401)
    data = body(request)
    try: event_id = uuid.UUID(str(data.get('event_id')))
    except (ValueError, AttributeError): raise InputError('Invalid usage event ID')
    tokens = number(data.get('tokens'), 'token count', 100_000_000)
    model = text(data.get('model'), 'model',150)
    metadata = data.get('metadata', {})
    if not isinstance(metadata, dict): raise InputError('Invalid usage metadata')
    estimate = (Decimal(tokens) * b.rate_per_million / Decimal(1_000_000)).quantize(Decimal('0.0000000001')) if b.rate_per_million is not None else None
    _, created = UsageEvent.objects.get_or_create(bollard=b,event_id=event_id, defaults={'tokens':tokens,'model_name':model,'metadata':metadata,'estimated_usd':estimate})
    return JsonResponse({'ok':True,'created':created})
