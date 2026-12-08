from django.urls import path
from . import management_views as v

urlpatterns = [
    path('session/', v.session), path('login/', v.sign_in), path('logout/', v.sign_out),
    path('bollards/', v.bollards), path('users/', v.users),
    path('bollards/<str:bollard_id>/configure/', v.configure),
    path('bollards/<str:bollard_id>/rotate-token/', v.rotate_token),
    path('bollards/<str:bollard_id>/light/', v.light),
    path('devices/<str:bollard_id>/sync/', v.sync), path('devices/<str:bollard_id>/policy/', v.policy), path('devices/<str:bollard_id>/usage/', v.usage),
]
