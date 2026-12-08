"""Run against Django's isolated test database, no Gemini or hardware needed."""
import json
import uuid
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import Client, TestCase, override_settings
from django.utils import timezone
from .models import Bollard, UsageEvent
from .management_views import digest

BASE = '/api/management/'
User = get_user_model()


@override_settings(PINGO_FLEET_ONLY=True, ALLOWED_HOSTS=['testserver'])
class ManagementTests(TestCase):
    def setUp(self):
        self.admin=User.objects.create_user('admin',email='admin@example.test',password='test-password',is_staff=True)
        self.user=User.objects.create_user('owner',email='owner@example.test',password='test-password')
        self.other=User.objects.create_user('other',email='other@example.test',password='test-password')
        self.viewer=User.objects.create_user('viewer',password='test-password')
        self.viewer.groups.add(Group.objects.create(name='Bollard Viewer'))
        self.b=Bollard.objects.create(public_id='BLD-A',name='A',device_id='PI-A',token_hash=digest('token-a'),last_seen=timezone.now())
        self.b.members.add(self.user,self.viewer)
        self.b2=Bollard.objects.create(public_id='BLD-B',name='B',device_id='PI-B',token_hash=digest('token-b'),last_seen=timezone.now())
        self.b2.members.add(self.other)

    def send(self,path,payload,method='post',**headers):
        return getattr(self.client,method)(BASE+path,data=json.dumps(payload),content_type='application/json',**headers)

    def test_unauthenticated_list_denied(self):
        self.assertEqual(self.client.get(BASE+'bollards/').status_code,401)

    def test_admin_registration_and_hash(self):
        self.client.force_login(self.admin)
        r=self.send('bollards/',{'name':'New','device_id':'PI-NEW'})
        self.assertEqual(r.status_code,201)
        d=r.json(); b=Bollard.objects.get(public_id=d['bollard']['id'])
        self.assertEqual(b.token_hash,digest(d['device_token']))
        self.assertNotIn('device_token',self.client.get(BASE+'bollards/').content.decode())
        self.assertNotIn('token_hash',self.client.get(BASE+'bollards/').content.decode())

    def test_scoped_user_and_cross_device_denial(self):
        self.client.force_login(self.user)
        self.assertEqual([b['id'] for b in self.client.get(BASE+'bollards/').json()['bollards']],['BLD-A'])
        self.assertEqual(self.send('bollards/BLD-B/light/',{'action':'on'}).status_code,404)
        self.assertEqual(self.send('bollards/BLD-A/configure/',{'gemini_enabled':False},'patch').status_code,403)
        self.assertEqual(self.send('bollards/',{'name':'No','device_id':'PI-X'}).status_code,403)
        self.assertEqual(self.send('users/',{'email':'x@example.test'}).status_code,403)
        self.assertEqual(self.send('bollards/BLD-A/light/',{'action':'rgb','r':255,'g':0,'b':0}).status_code,202)
        self.assertEqual(self.send('bollards/BLD-A/light/',{'action':'on'}).status_code,409)
        self.b.refresh_from_db();self.assertEqual(self.b.command['r'],255)

    def test_viewer_cannot_change_light(self):
        self.client.force_login(self.viewer)
        self.assertEqual(len(self.client.get(BASE+'bollards/').json()['bollards']),1)
        self.assertEqual(self.send('bollards/BLD-A/light/',{'action':'on'}).status_code,403)

    def test_device_token_is_bound_and_usage_idempotent(self):
        self.assertEqual(self.send('devices/BLD-B/sync/',{},HTTP_AUTHORIZATION='Bearer token-a').status_code,401)
        self.b.rate_per_million='10';self.b.save()
        event={'event_id':str(uuid.uuid4()),'model':'test-model','tokens':1000}
        for _ in range(2):
            self.assertEqual(self.send('devices/BLD-A/usage/',event,HTTP_AUTHORIZATION='Bearer token-a').status_code,200)
        self.assertEqual(UsageEvent.objects.count(),1)
        self.assertEqual(str(UsageEvent.objects.get().estimated_usd),'0.0100000000')

    def test_device_ack_and_policy_do_not_override_configuration(self):
        self.b.command={'action':'on'};self.b.command_version=1;self.b.gemini_enabled=False;self.b.save()
        p=self.send('devices/BLD-A/policy/',{},HTTP_AUTHORIZATION='Bearer token-a')
        self.assertFalse(p.json()['gemini_enabled'])
        r=self.send('devices/BLD-A/sync/',{'ack':1,'reported':{'online':True,'is_on':True}},HTTP_AUTHORIZATION='Bearer token-a')
        self.assertEqual(r.status_code,200);self.assertIsNone(r.json()['command'])
        self.b.refresh_from_db();self.assertEqual(self.b.acknowledged_version,1);self.assertFalse(self.b.gemini_enabled)

    def test_browser_mutations_require_csrf(self):
        browser=Client(enforce_csrf_checks=True);browser.force_login(self.admin)
        r=browser.post(BASE+'bollards/',data='{}',content_type='application/json')
        self.assertEqual(r.status_code,403)
        self.assertEqual(browser.get(BASE+'session/').status_code,200)
        self.assertIn('csrftoken',browser.cookies)
