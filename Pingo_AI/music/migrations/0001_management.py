from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    initial = True
    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL)]
    operations = [
        migrations.CreateModel(name='Bollard', fields=[
            ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
            ('public_id', models.CharField(max_length=48, unique=True)),
            ('name', models.CharField(max_length=120)), ('location', models.CharField(blank=True, max_length=160)),
            ('device_id', models.CharField(max_length=120, unique=True)), ('token_hash', models.CharField(max_length=64)),
            ('gemini_enabled', models.BooleanField(default=True)),
            ('rate_per_million', models.DecimalField(blank=True, decimal_places=6, max_digits=12, null=True)),
            ('monthly_budget', models.DecimalField(blank=True, decimal_places=2, max_digits=12, null=True)),
            ('last_seen', models.DateTimeField(blank=True, null=True)), ('reported', models.JSONField(default=dict)),
            ('command', models.JSONField(default=dict)), ('command_version', models.PositiveIntegerField(default=0)),
            ('acknowledged_version', models.PositiveIntegerField(default=0)), ('command_error', models.CharField(blank=True, max_length=200)),
            ('created_at', models.DateTimeField(auto_now_add=True)),
            ('members', models.ManyToManyField(blank=True, related_name='managed_bollards', to=settings.AUTH_USER_MODEL)),
        ]),
        migrations.CreateModel(name='UsageEvent', fields=[
            ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
            ('event_id', models.UUIDField()), ('model_name', models.CharField(max_length=150)),
            ('tokens', models.PositiveBigIntegerField()), ('metadata', models.JSONField(default=dict)),
            ('estimated_usd', models.DecimalField(decimal_places=10, max_digits=20, null=True)),
            ('recorded_at', models.DateTimeField(auto_now_add=True)),
            ('bollard', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='usage_events', to='music.bollard')),
        ]),
        migrations.AddConstraint(model_name='usageevent', constraint=models.UniqueConstraint(fields=('bollard','event_id'), name='unique_bollard_usage_event')),
        migrations.AddIndex(model_name='usageevent', index=models.Index(fields=['bollard','recorded_at'], name='music_usage_bollard_1_idx')),
    ]
