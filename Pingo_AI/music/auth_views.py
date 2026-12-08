"""Authentication views for admin and user login."""

import json
import os
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import User
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
import hmac

User = get_user_model()


@csrf_exempt
@require_http_methods(["POST"])
def login(request):
    """Admin login endpoint."""
    try:
        data = json.loads(request.body)
        username = data.get('username', '').strip()
        password = data.get('password', '').strip()

        if not username or not password:
            return JsonResponse(
                {'success': False, 'error': 'Username and password required'},
                status=400
            )

        user = authenticate(request, username=username, password=password)

        if user is None:
            return JsonResponse(
                {'success': False, 'error': 'Invalid credentials'},
                status=401
            )

        # Check if user is staff (admin)
        if not user.is_staff:
            return JsonResponse(
                {'success': False, 'error': 'User does not have admin privileges'},
                status=403
            )

        # Create session
        from django.contrib.auth import login as auth_login
        auth_login(request, user)

        return JsonResponse({
            'success': True,
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'is_staff': user.is_staff,
                'is_superuser': user.is_superuser
            },
            'message': 'Login successful'
        })

    except json.JSONDecodeError:
        return JsonResponse(
            {'success': False, 'error': 'Invalid JSON'},
            status=400
        )
    except Exception as e:
        return JsonResponse(
            {'success': False, 'error': str(e)},
            status=500
        )


@csrf_exempt
@require_http_methods(["POST"])
def register_admin(request):
    """Register a new admin user (requires existing admin token)."""
    try:
        # Verify admin registration token
        token = request.headers.get('Authorization', '').replace('Bearer ', '')
        admin_token = os.getenv('ADMIN_REGISTRATION_TOKEN', '')

        if not admin_token or not hmac.compare_digest(token, admin_token):
            return JsonResponse(
                {'success': False, 'error': 'Invalid or missing admin registration token'},
                status=401
            )

        data = json.loads(request.body)
        username = data.get('username', '').strip()
        email = data.get('email', '').strip()
        password = data.get('password', '').strip()

        if not all([username, email, password]):
            return JsonResponse(
                {'success': False, 'error': 'Username, email, and password required'},
                status=400
            )

        if len(password) < 8:
            return JsonResponse(
                {'success': False, 'error': 'Password must be at least 8 characters'},
                status=400
            )

        # Check if user exists
        if User.objects.filter(username=username).exists():
            return JsonResponse(
                {'success': False, 'error': 'Username already exists'},
                status=400
            )

        # Create admin user
        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            is_staff=True,
            is_superuser=True
        )

        return JsonResponse({
            'success': True,
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'is_staff': user.is_staff,
                'is_superuser': user.is_superuser
            },
            'message': 'Admin user created successfully'
        }, status=201)

    except json.JSONDecodeError:
        return JsonResponse(
            {'success': False, 'error': 'Invalid JSON'},
            status=400
        )
    except Exception as e:
        return JsonResponse(
            {'success': False, 'error': str(e)},
            status=500
        )


@csrf_exempt
@require_http_methods(["GET"])
def get_session(request):
    """Get current session info."""
    if request.user.is_authenticated:
        return JsonResponse({
            'success': True,
            'authenticated': True,
            'user': {
                'id': request.user.id,
                'username': request.user.username,
                'email': request.user.email,
                'is_staff': request.user.is_staff,
                'is_superuser': request.user.is_superuser
            }
        })

    return JsonResponse({
        'success': True,
        'authenticated': False
    })


@csrf_exempt
@require_http_methods(["POST"])
def logout(request):
    """Logout current user."""
    from django.contrib.auth import logout as auth_logout
    auth_logout(request)
    return JsonResponse({'success': True, 'message': 'Logout successful'})
