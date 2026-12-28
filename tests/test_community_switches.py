"""The switches of hugo.toml: newsletter, forum, slack (docs/community.md) and analytics (docs/website-analytics.md). Each combination is built and
read. Needs hugo."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

from prerequisites import needs

ROOT = Path(__file__).resolve().parents[1]


def build(test, **params):
    out = Path(tempfile.mkdtemp(prefix='lead-switches-'))
    test.addCleanup(shutil.rmtree, out)
    env = {k: v for k, v in os.environ.items() if not k.startswith('HUGO_')}
    env.update({'HUGO_PARAMS_' + k.upper(): v for k, v in params.items()})
    r = subprocess.run(['hugo', '--source', str(ROOT), '--destination', str(out)], env=env,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
    return r, lambda path: (out / path / 'index.html').read_text()


@needs(shutil.which('hugo'), 'hugo')
class SwitchTests(unittest.TestCase):
    def test_off(self):
        r, page = build(self, newsletter='', forum='', slack='true')
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertNotIn('data-form-send', page('subscribe-to-our-newsletter'))
        self.assertIn('Join Slack', page('helpsupport/ask'))

        self.assertNotIn('data-forum-privacy', page('privacy-policy'))

    def test_own_forum_requires_an_approved_notice_at_launch(self):
        for approved in ('false', 'true'):
            r, page = build(self, forum='own', slack='true', forumprivacyapproved=approved)
            self.assertEqual(r.returncode, 0, r.stdout)
            self.assertIn('data-forum-active', page('forum-shell'))
            self.assertIn('href="/helpsupport/ask/#slack"', page('community'))
            self.assertIn('href="/forum/"', page('community'))
            self.assertIn('authenticator app', page('privacy-policy'))
            self.assertNotIn('no user accounts', page('privacy-policy'))
            out = Path(r.args[r.args.index('--destination') + 1])
            launch = subprocess.run([sys.executable, ROOT / 'tools/check_launch.py', out, '--forum-and-slack'], capture_output=True, text=True)
            self.assertEqual(launch.returncode, int(approved == 'false'), launch.stdout)
            if approved == 'false':
                self.assertIn('approved forum privacy notice', launch.stdout)

    def test_joint_launch_catches_a_missing_channel_and_only_counts_local_uploads(self):
        for forum, slack, expected in [('own', 'false', 'needs Slack'), ('', 'true', 'needs the forum')]:
            r, page = build(self, forum=forum, slack=slack, forumprivacyapproved='true')
            self.assertEqual(r.returncode, 0, r.stdout)
            out = Path(r.args[r.args.index('--destination') + 1])
            (out / 'host-links.html').write_text('<a href="https://elsewhere.example/wp-content/uploads/foreign.pdf">External</a>'
                                                 '<a href="/wp-content/uploads/local.pdf">Local</a>')
            result = subprocess.run([sys.executable, ROOT / 'tools/check_launch.py', out, '--forum-and-slack'],
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, 1)
            self.assertIn(expected, result.stdout)
            self.assertIn('1 address(es) under wp-content: e.g. wp-content/uploads/local.pdf', result.stdout)

    def test_newsletter_posts_to_the_plugin(self):
        r, page = build(self, newsletter='wordpress', forum='', slack='true')
        self.assertEqual(r.returncode, 0, r.stdout)
        form = re.search(r'<form[^>]*id="subscribe".*?</form>', page('subscribe-to-our-newsletter'), re.S).group(0)
        for part in ('action="/ajax.php?action=tnp&amp;na=s"', 'data-form-send="/ajax.php?action=tnp&amp;na=sa"',
                     'name="ne"', 'name="nl[]" value="1"'):
            self.assertIn(part, form)
        self.assertNotIn('disabled', form)
        self.assertIn('#subscribe', page('events'))

    def test_forum_replaces_slack(self):
        for forum, address in (('discourse', 'https://leaddbs.discourse.group/new-topic'), ('github', 'https://github.com/netstim/leaddbs/discussions/new')):
            r, page = build(self, newsletter='', forum=forum, slack='false')
            self.assertEqual(r.returncode, 0, r.stdout)
            self.assertIn(address, page('helpsupport/ask'))
            for path in ('helpsupport/ask', 'events', 'contact', 'community', 'manual', '.'):
                self.assertNotRegex(page(path), r'(?i)inviter\.co|leadsuite|join slack|user slack', path)

    def test_visits_are_counted_only_when_it_is_on_and_only_on_the_live_site(self):
        for params, counted in (({}, False), ({'analytics': 'plausible'}, True), ({'analytics': 'plausible', 'preview': 'true'}, False)):
            r, page = build(self, **params)
            self.assertEqual(r.returncode, 0, r.stdout)
            self.assertEqual('data-measure=' in page('.')[:600], counted, params)
        for params in ({'analytics': 'nosuch'}, {'analytics': 'umami'}):   # umami has no id yet
            self.assertNotEqual(build(self, **params)[0].returncode, 0, params)

    def test_nowhere_to_ask_or_an_unknown_name_stops_the_build(self):
        for params in ({'slack': 'false'}, {'forum': 'nosuch'}, {'newsletter': 'nosuch'}):
            r, _ = build(self, **params)
            self.assertNotEqual(r.returncode, 0, params)


if __name__ == '__main__':
    unittest.main()
