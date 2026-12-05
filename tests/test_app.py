import json
import os
import unittest
from unittest.mock import patch

from app import app, normalize_result, prepare_email


class EmailCheckTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_requires_some_email_content(self):
        response = self.client.post('/api/analyze', json={'sender': '', 'subject': '', 'body': '', 'links': []})
        self.assertEqual(response.status_code, 400)

    def test_rejects_non_web_link(self):
        with self.assertRaises(ValueError):
            prepare_email({'body': 'Please check', 'links': ['javascript:alert(1)']})

    def test_extracts_link_without_visiting_it(self):
        email = prepare_email({'body': 'Visit https://bank-check.example/verify.'})
        self.assertEqual(email['links'][0]['hostname'], 'bank-check.example')
        self.assertEqual(email['links'][0]['url'], 'https://bank-check.example/verify')

    def test_normalizes_unexpected_ai_verdict(self):
        result = normalize_result(json.dumps({'verdict': 'certainly safe', 'signals': [], 'next_step': 'Open the bank app'}))
        self.assertEqual(result['verdict'], 'unclear')

    def test_analyze_returns_ai_result(self):
        verdict = {'verdict': 'high', 'summary': 'The email asks for your OTP.', 'signals': ['It requests an OTP.'], 'next_step': 'Open your bank app independently.'}
        with patch('app.analyze_email', return_value=verdict):
            response = self.client.post('/api/analyze', json={'body': 'Please send your OTP.'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json['verdict'], 'high')

    def test_missing_key_is_reported(self):
        with patch.dict(os.environ, {}, clear=True):
            response = self.client.post('/api/analyze', json={'body': 'Please verify your account.'})
        self.assertEqual(response.status_code, 503)


if __name__ == '__main__':
    unittest.main()
