from django.conf import settings
from django.db import models


class Bollard(models.Model):
    public_id = models.CharField(max_length=48, unique=True)
    name = models.CharField(max_length=120)
    location = models.CharField(max_length=160, blank=True)
    device_id = models.CharField(max_length=120, unique=True)
    token_hash = models.CharField(max_length=64)
    members = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='managed_bollards', blank=True)
    gemini_enabled = models.BooleanField(default=True)
    rate_per_million = models.DecimalField(max_digits=12, decimal_places=6, null=True, blank=True)
    monthly_budget = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    last_seen = models.DateTimeField(null=True, blank=True)
    reported = models.JSONField(default=dict)
    command = models.JSONField(default=dict)
    command_version = models.PositiveIntegerField(default=0)
    acknowledged_version = models.PositiveIntegerField(default=0)
    command_error = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class UsageEvent(models.Model):
    bollard = models.ForeignKey(Bollard, on_delete=models.CASCADE, related_name='usage_events')
    event_id = models.UUIDField()
    model_name = models.CharField(max_length=150)
    tokens = models.PositiveBigIntegerField()
    metadata = models.JSONField(default=dict)
    estimated_usd = models.DecimalField(max_digits=20, decimal_places=10, null=True)
    recorded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['bollard', 'event_id'], name='unique_bollard_usage_event')]
        indexes = [models.Index(fields=['bollard', 'recorded_at'], name='music_usage_bollard_1_idx')]
