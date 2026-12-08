import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock
from . import fleet_client as client


class FleetClientTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        env = patch.dict(os.environ, {'PINGO_FLEET_URL':'http://127.0.0.1:8000','BOLLARD_ID':'BLD-TEST1','DEVICE_TOKEN':'test-only','PINGO_FLEET_OUTBOX':self.tmp.name})
        env.start(); self.addCleanup(env.stop)

    def test_durable_metadata_and_retry(self):
        m = Mock(total_token_count=120, thoughts_token_count=5)
        m.model_dump.return_value = {'total_token_count':120,'thoughts_token_count':5}
        client.record_usage('test-model',m)
        path, = list((Path(self.tmp.name)/'BLD-TEST1').glob('*.json'))
        event = json.loads(path.read_text())
        self.assertEqual(event['tokens'],125)
        with patch.object(client,'call',side_effect=RuntimeError('network')):
            with self.assertRaises(RuntimeError): client.flush_usage()
        self.assertTrue(path.exists())
        with patch.object(client,'call',return_value={'ok':True}) as send:
            client.flush_usage()
            send.assert_called_once_with('usage',event)
        self.assertFalse(path.exists())

    def test_no_credential_over_plain_remote_http(self):
        with patch.dict(os.environ,{'PINGO_FLEET_URL':'http://192.168.1.20:8000'}), patch.object(client.requests,'post') as post:
            with self.assertRaises(RuntimeError): client.call('sync',{})
            post.assert_not_called()

    def test_device_specific_credentials(self):
        response=Mock(status_code=200);response.json.return_value={'ok':True}
        with patch.object(client.requests,'post',return_value=response) as post:
            client.call('sync',{})
        args, kwargs = post.call_args
        self.assertIn('/devices/BLD-TEST1/sync/',args[0])
        self.assertEqual(kwargs['headers']['Authorization'],'Bearer test-only')
        self.assertFalse(kwargs['allow_redirects'])

    def test_no_usage_without_metadata(self):
        client.record_usage('model',None)
        self.assertEqual(list(Path(self.tmp.name).rglob('*.json')),[])
