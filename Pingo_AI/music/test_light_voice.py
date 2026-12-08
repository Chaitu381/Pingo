import os
from unittest import TestCase
from unittest.mock import patch, Mock
import requests
from .light_voice import light_request, execute_light_tool, LIGHT_INSTRUCTIONS
from .bulb import control

class LightVoiceTests(TestCase):
    def test_multilingual_colors(self):
        for aliases, rgb in [(['red','लाल','ఎరుపు','laal','రెడ్'], (255,0,0)), (['green','हरा','ఆకుపచ్చ','hara','గ్రీన్'], (0,255,0)), (['blue','नीला','నీలం'], (0,0,255)), (['yellow','पीला','పసుపు'], (255,255,0)), (['pink','गुलाबी','గులాబీ'], (255,192,203))]:
            for alias in aliases:
                with self.subTest(alias=alias):
                    self.assertEqual(light_request('set_light_named_color', {'color':alias}), ('rgb', dict(zip(('r','g','b'),rgb))))
    def test_custom_rgb_integral_float(self):
        self.assertEqual(light_request('set_light_color', {'r':128.0,'g':43,'b':255.0}), ('rgb', {'r':128,'g':43,'b':255}))
    def test_invalid_args(self):
        for value in (True, '255', -1, 256, 1.2, float('nan'), float('inf'), None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                light_request('set_light_color', {'r':value,'g':0,'b':1})
        for name,args in [('set_light_named_color',{'color':'unknown'}), ('set_light_power',{'on':'false'}), ('set_light_brightness',{'percent':101}), ('set_light_color',{'r':0,'g':0,'b':0})]:
            with self.assertRaises(ValueError): light_request(name,args)
    def test_power_brightness(self):
        self.assertEqual(light_request('set_light_power', {'on':False}), ('off',{}))
        self.assertEqual(light_request('set_light_power', {'on':True}), ('on',{}))
        self.assertEqual(light_request('set_light_brightness', {'percent':50.0}), ('brightness',{'brightness':128}))
    @patch.dict(os.environ, {'PINGO_LIGHT_TOKEN':'a'*32})
    @patch('music.light_voice.requests.post')
    def test_voice_http_contract(self, post):
        post.return_value = Mock(ok=True); post.return_value.json.return_value={'success':True}
        self.assertTrue(execute_light_tool('set_light_named_color', {'color':'ఎరుపు'}, 'http://localhost:8000')['success'])
        post.assert_called_once_with('http://localhost:8000/api/device/bulb/rgb/', json={'r':255,'g':0,'b':0}, headers={'Authorization':'Bearer '+'a'*32}, timeout=6)
    @patch.dict(os.environ, {'PINGO_LIGHT_TOKEN':'a'*32})
    @patch('music.light_voice.requests.post')
    def test_failure_not_success(self, post):
        for data,ok in [({'success':False,'error':'offline'},False), ([],True), ({'success':False},True)]:
            post.return_value=Mock(ok=ok); post.return_value.json.return_value=data
            self.assertFalse(execute_light_tool('set_light_power',{'on':True},'http://localhost')['success'])
        post.side_effect=requests.Timeout()
        self.assertFalse(execute_light_tool('set_light_power',{'on':True},'http://localhost')['success'])
    @patch.dict(os.environ, {'PINGO_LIGHT_TOKEN':''})
    @patch('music.light_voice.requests.post')
    def test_missing_token(self, post):
        self.assertFalse(execute_light_tool('set_light_power',{'on':True},'http://localhost')['success']); post.assert_not_called()
    @patch('music.bulb.exchange', return_value={'success':True})
    def test_voice_and_web_same_transport(self, exchange):
        for color in ('green','हरा','ఆకుపచ్చ'):
            action, payload=light_request('set_light_named_color',{'color':color}); control(action,payload)
        control('rgb',{'r':0,'g':255,'b':0})
        self.assertEqual(exchange.call_count,4)
        for call in exchange.call_args_list:
            self.assertEqual(call.args, ('setPilot',{'r':0,'g':255,'b':0,'state':True,'c':0,'w':0}))
    def test_prompt_examples(self):
        for phrase in ('लाइट का रंग लाल','లైట్ రంగు ఎరుపుగా','change the light to red','light green cheyyi'):
            self.assertIn(phrase,LIGHT_INSTRUCTIONS)
