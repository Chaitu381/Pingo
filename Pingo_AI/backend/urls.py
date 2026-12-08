"""URL configuration.

Fleet dashboard API lives under /api/management/. Fleet-only deployments
(PINGO_FLEET_ONLY=true) never expose the legacy Pi music, auth and local bulb APIs.
"""

from django.conf import settings
from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    # Fleet dashboard (Pingo Smart Bollard UI)
    path("api/management/", include("music.management_urls")),

    # Django admin
    path("admin/", admin.site.urls),
]

if not settings.PINGO_FLEET_ONLY:
    from music.bulb_views import bulb_api
    from music.auth_views import login, register_admin, get_session, logout

    urlpatterns += [
        # Legacy auth endpoints
        path("api/auth/login/", login, name="api_login"),
        path("api/auth/register/", register_admin, name="api_register"),
        path("api/auth/session/", get_session, name="api_session"),
        path("api/auth/logout/", logout, name="api_logout"),

        # Local bulb endpoints (token-protected)
        path("api/device/bulb/<str:action>/", bulb_api),

        # Music endpoints
        path("", include("music.urls")),
    ]
