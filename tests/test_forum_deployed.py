"""Offline checks for the post-upload probe and inbox monitor's sign-in request."""
from contextlib import redirect_stdout
from io import StringIO
import os
import unittest
from unittest.mock import MagicMock, patch

from tools import forum_deployed as probe


PROMPT = 401, {'WWW-Authenticate': 'Basic realm="Lead-DBS Preview"'}, b''
REDIRECT = 302, {'Location': probe.ORIGIN + probe.SIGN_IN}, b''
FORM = 200, {}, b'<div class="preview-banner" data-forum-active><form method="post" action="/dev/forum/sign-in/"><input name="email">'
INVALID = 400, {}, b'<p id="email-wrong">Enter a valid email address.</p>'


class DeployedForum(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {'HETZNER_DEV_USERNAME': 'test', 'HETZNER_DEV_PASSWORD': 'secret'}, clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.requests = []
        self.responses = []
        connection = patch.object(probe.http.client, 'HTTPSConnection', side_effect=self.connect)
        connection.start()
        self.addCleanup(connection.stop)
        output = redirect_stdout(StringIO())
        self.output = output.__enter__()
        self.addCleanup(output.__exit__, None, None, None)

    def connect(self, host, timeout):
        client = MagicMock()
        client.request.side_effect = lambda *args: self.requests.append((host, *args))
        response = client.getresponse.return_value.__enter__.return_value
        response.status, response.headers, body = self.responses.pop(0)
        response.read.return_value = body
        return client

    def test_both_entry_points_prompt_then_reach_email_validation(self):
        self.responses = [PROMPT, PROMPT, REDIRECT, FORM, INVALID, FORM, INVALID]
        probe.check()
        self.assertEqual(len(self.requests), 7)
        for i, (host, method, path, body, headers) in enumerate(self.requests):
            self.assertEqual(path, probe.SIGN_IN)
            self.assertEqual(host, probe.BARE if i in (0, 2) else probe.HOST)
            self.assertEqual('Authorization' in headers, i >= 2)
            if i in (4, 6):
                self.assertEqual((method, body, headers['Origin']), ('POST', b'email=', probe.ORIGIN))
            else:
                self.assertEqual((method, body), ('GET', None))

    def test_deploy_requires_form_validation_even_when_the_gate_is_present(self):
        os.environ.clear()
        self.responses = [PROMPT, PROMPT]
        with self.assertRaisesRegex(RuntimeError, 'Preview login required'):
            probe.check(require_auth=True)
        self.assertFalse(self.responses)

    def test_missing_credentials_still_checks_protection(self):
        os.environ.clear()
        self.responses = [PROMPT, PROMPT]
        probe.check()
        self.assertIn('::warning::', self.output.getvalue())
        self.assertEqual(len(self.requests), 2)
        with self.assertRaises(RuntimeError):
            probe.request_code('monitor@example.org')
        os.environ['HETZNER_DEV_USERNAME'] = 'test'
        self.responses = [PROMPT, PROMPT]
        with self.assertRaises(RuntimeError):
            probe.check()

    def test_fail_closed_on_unprotected_preview_redirect_or_origin_regression(self):
        for sequence in ([FORM], [PROMPT, (401, {}, b'')], [PROMPT, PROMPT, (302, {'Location': 'https://other.invalid/'}, b'')],
                         [PROMPT, PROMPT, REDIRECT, FORM, (403, {}, b'')], [PROMPT, PROMPT, REDIRECT, FORM, (400, {}, b'')]):
            self.responses = list(sequence)
            with self.assertRaises(RuntimeError):
                probe.check()
            self.assertFalse(self.responses)
        with self.assertRaises(ValueError):
            probe.visit('other.invalid', probe.credentials())

    def test_inbox_helper_checks_code_redirect_and_does_not_follow_it(self):
        self.responses = [(303, {'Location': '/dev/forum/code/', 'Server-Timing': 'mail;dur=2'}, b''),
                          (303, {'Location': 'https://other.invalid/'}, b'')]
        self.assertEqual(probe.request_code('test+monitor@example.org'), 'mail;dur=2')
        self.assertEqual(self.requests[0][:4], (probe.HOST, 'POST', probe.SIGN_IN, b'email=test%2Bmonitor%40example.org'))
        with self.assertRaises(RuntimeError):
            probe.request_code('test+monitor@example.org')
        self.assertEqual(len(self.requests), 2)
