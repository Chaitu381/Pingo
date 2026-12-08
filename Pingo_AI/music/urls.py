
from django.urls import path
from . import views

urlpatterns = [
    path("spotify/login/", views.spotify_login, name="spotify_login"),
    path("spotify/callback/", views.spotify_callback, name="spotify_callback"),
    path("youtube/pause-song/", views.pause_song, name="pause_song"),
    path("youtube/resume-song/", views.resume_song, name="resume_song"),
    # Existing routes
    path(
        "youtube/play-song/",
        views.youtube_play_song,
        name="youtube_play_song"
    ),

    path(
        "youtube/stop-song/",
        views.stop_song,
        name="stop_song"
    ),

    path(
        "spotify/play-song/",
        views.play_song,
        name="play_song"
    ),

    # ======================================
    # AUDIO VOLUME ROUTES
    # ======================================

    path(
        "audio/volume-up/",
        views.volume_up,
        name="volume_up"
    ),

    path(
        "audio/volume-down/",
        views.volume_down,
        name="volume_down"
    ),

    path(
        "audio/set-volume/",
        views.set_volume_api,
        name="set_volume_api"
    ),

    path(
        "audio/mute/",
        views.mute,
        name="mute"
    ),

    path(
        "audio/unmute/",
        views.unmute,
        name="unmute"
    ),

    path(
        "audio/current-volume/",
        views.current_volume,
        name="current_volume"
    ),
]
