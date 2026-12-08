from unittest import TestCase
from unittest.mock import patch
from .bulb import control

class BulbTests(TestCase):
    @patch('music.bulb.exchange', return_value={'success': True})
    def test_rgb(self, exchange):
        self.assertTrue(control('rgb', {'r':255,'g':0,'b':0})['success'])
        exchange.assert_called_once_with('setPilot', {'r':255,'g':0,'b':0,'c':0,'w':0,'state':True})
    @patch('music.bulb.exchange')
    def test_invalid(self, exchange):
        for r in (-1,256,True,'255'):
            with self.assertRaises(ValueError): control('rgb', {'r':r,'g':0,'b':0})
        exchange.assert_not_called()
    @patch('music.bulb.exchange', return_value={'success':False})
    def test_rejected(self, exchange):
        with self.assertRaises(RuntimeError): control('off', {})
    @patch('music.bulb.exchange', return_value={'state':True,'r':0,'g':255,'b':0,'dimming':50})
    def test_status(self, exchange):
        self.assertEqual(control('status', {}), {'success':True,'online':True,'is_on':True,'brightness':128,'r':0,'g':255,'b':0})
    @patch('music.bulb.exchange', return_value={'success':True})
    def test_brightness(self, exchange):
        control('brightness', {'brightness':0}); exchange.assert_called_with('setPilot', {'state':False})
        control('brightness', {'brightness':255}); exchange.assert_called_with('setPilot', {'state':True,'dimming':100})

class WizColourTests(TestCase):
    def test_vivid_colours_use_at_most_two_channels(self):
        from .bulb import to_wiz
        for rgb in [(28,92,242),(239,68,68),(124,58,237),(255,140,0),(10,200,120)]:
            p = to_wiz(*rgb)
            self.assertLessEqual(sum(1 for k in 'rgb' if p[k] > 0), 2, (rgb, p))
        self.assertEqual(to_wiz(28,92,242), {'r':0,'g':76,'b':255,'c':0,'w':0})
    def test_pastel_and_white(self):
        from .bulb import to_wiz
        self.assertEqual(to_wiz(255,255,255), {'temp': 4200})
        p = to_wiz(255,192,203); self.assertEqual(p['r'], 255); self.assertTrue(p['g'] > 0 and p['b'] > 0)
    @patch('music.bulb.exchange', return_value={'success': True})
    def test_temp(self, exchange):
        control('temp', {'kelvin': 2700}); exchange.assert_called_with('setPilot', {'state':True,'temp':2700})
        with self.assertRaises(ValueError): control('temp', {'kelvin': 1000})
    @patch('music.bulb.exchange', return_value={'state':True,'temp':2700,'dimming':100})
    def test_status_white(self, exchange):
        st = control('status', {}); self.assertEqual(st['temp'], 2700); self.assertIn('r', st)
