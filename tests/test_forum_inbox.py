"""Synthetic sign-in delivery checks. No external mail or IMAP access."""
import importlib.util
import io
import unittest
from contextlib import redirect_stdout
from email.utils import formatdate
from pathlib import Path
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location('forum_inbox', Path(__file__).resolve().parents[1] / 'tools/forum_inbox.py')
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)

NOW = 1_800_000_000
TO, SENDER = 'test@example.org', 'forum@example.org'


def headers(to=TO, sender=SENDER, when=NOW, subject='123456 is your code for the Lead-DBS forum'):
    return (f'From: Lead-DBS forum <{sender}>\r\nTo: {to}\r\nDate: {formatdate(when)}\r\n'
            f'Subject: {subject}\r\n\r\n').encode()


class InboxTests(unittest.TestCase):
    def setUp(self):
        config = {k: 'private' for k in probe.SETTINGS}
        config.update(FORUM_INBOX_ENABLED='true', FORUM_INBOX_ADDRESS=TO, FORUM_INBOX_SENDER=SENDER)
        self.env = self.enterContext(patch.dict(probe.os.environ, config))
        self.imap = self.enterContext(patch.object(probe.imaplib, 'IMAP4_SSL'))
        self.box = self.imap.return_value.__enter__.return_value
        self.box.select.return_value = self.box.login.return_value = self.box.noop.return_value = ('OK', [])
        self.box.response.return_value = ('UIDNEXT', [b'42'])
        self.clock = self.enterContext(patch.object(probe, 'time'))
        self.clock.time.return_value = NOW
        self.clock.monotonic.side_effect = lambda: self.elapsed
        self.clock.sleep.side_effect = self.advance
        self.elapsed = 0
        self.send = Mock(side_effect=lambda address: self.advance(4) or 'mail;dur=1220')

    def advance(self, seconds):
        self.elapsed += seconds

    def check(self, expected):
        with redirect_stdout(io.StringIO()) as out:
            self.assertEqual(probe.monitor(self.send), expected)
        for secret in [TO, SENDER, '123456', 'private']:
            self.assertNotIn(secret, out.getvalue())
        return out.getvalue()

    def test_only_new_matching_mail_counts_and_the_timer_includes_the_request(self):
        self.box.uid.side_effect = [('OK', [b'41']), ('OK', [b'42 43']),
                                    ('OK', [(b'', headers(when=NOW - 3600))]), ('OK', [(b'', headers())])]
        summary = self.check(0)
        self.assertIn('1220 ms', summary)
        self.assertIn('7.0 seconds', summary)
        self.box.select.assert_called_once_with('INBOX', readonly=True)
        self.send.assert_called_once_with(TO)
        self.assertEqual([call.args[1] for call in self.box.uid.call_args_list if call.args[0] == 'FETCH'], ['42', '43'])
        self.assertIn('BODY.PEEK[HEADER.FIELDS', self.box.uid.call_args.args[2])

    def test_unrelated_mail_does_not_count(self):
        for message in [headers(to=SENDER), headers(sender=TO), headers(subject='A new reply')]:
            self.assertFalse(probe.matches(message, TO, SENDER, NOW))

    def test_late_delivery_and_missing_delivery_fail_without_sending_again(self):
        self.box.uid.return_value = ('OK', [b''])
        self.assertIn('within 180 seconds', self.check(1))
        self.send.assert_called_once()
        self.elapsed = 0
        self.box.uid.side_effect = [('OK', [b''])] * 19 + [('OK', [b'42']), ('OK', [(b'', headers())])]
        self.assertIn('61.0 seconds', self.check(1))

    def test_missing_opt_in_and_mailbox_errors_prevent_the_request(self):
        self.env['FORUM_INBOX_ENABLED'] = 'false'
        self.check(1)
        self.imap.assert_not_called()
        self.env['FORUM_INBOX_ENABLED'] = 'true'
        self.box.login.side_effect = RuntimeError('private 123456')
        self.assertIn('opening the test inbox', self.check(1))
        self.send.assert_not_called()


if __name__ == '__main__':
    unittest.main()
