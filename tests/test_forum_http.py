"""The site's own forum (server/forum/) on a loopback PHP server, as a visitor and as the team use it. Mail goes into a temporary
folder, never to a real address."""
import concurrent.futures
import contextlib
from email import message_from_bytes, policy
import html
import http.client
import http.cookiejar
import json
import os
from pathlib import Path
import re
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request

from prerequisites import needs

ROOT = Path(__file__).resolve().parents[1]
SHELL = ('<!doctype html><html><head><title>Forum</title><meta name=robots content="noindex"><meta property="og:title" content="x">'
         '<link rel=manifest href=/site.webmanifest>'
         '<script>var a = 1</script></head><body><main><div data-forum></div></main></body></html>')


class Visitor:
    def __init__(self, site, origin=None):
        self.site, self.origin = site, origin or site
        self.jar = http.cookiejar.CookieJar()
        self.open = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar)).open

    def __call__(self, path, **form):
        """(status, address, page, headers)"""
        if form and 'who' not in form:   # as a page opened just before has it
            page = self.open(self.site + path.split('/forum/')[0] + '/forum/account/', timeout=20).read().decode()
            form['who'] = re.search(r'name="who" value="(\d*)"', page)[1]
        if form and path.endswith('/code/') and 'challenge' not in form:
            try:
                page = self.open(self.site + path, timeout=20).read().decode()
            except urllib.error.HTTPError as error:
                page = error.read().decode()
            if token := re.search(r'name="challenge" value="([^"]+)"', page):
                form['challenge'] = html.unescape(token[1])
        data = urllib.parse.urlencode(form).encode() if form else None
        request = urllib.request.Request(self.site + path, data, {'Origin': self.origin} if form else {})
        try:
            r = self.open(request, timeout=20)
        except urllib.error.HTTPError as error:
            r = error
        with r:
            return r.status, r.url.replace(self.site, ''), r.read().decode(), r.headers


@needs(shutil.which('php'), 'PHP CLI')
class ForumTests(unittest.TestCase):
    def setUp(self, base=''):
        self.tmp = Path(tempfile.mkdtemp(prefix='lead-forum-')).resolve()
        self.addCleanup(shutil.rmtree, self.tmp)
        web, here = self.tmp / 'web', self.tmp / ('web' + base)
        (here / 'forum-shell').mkdir(parents=True)
        (here / 'forum-shell/index.html').write_text(SHELL.replace('/site.webmanifest', base + '/site.webmanifest'))
        (here / 'forum-shell/questions.json').write_text(json.dumps([
            {'title': 'Why do my images not import?', 'url': '/manual/common-questions/#images', 'text': 'Remove spaces from folder names.'},
            {'title': 'Where is the VTA saved?', 'url': '/manual/common-questions/#vta', 'text': 'In the stimulations folder.'}]))
        shutil.copytree(ROOT / 'server/forum', here / 'forum')
        (self.tmp / 'outbox').mkdir()
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            port = s.getsockname()[1]
        self.site = f'http://127.0.0.1:{port}'
        self.db = self.tmp / 'forum.sqlite'
        config = self.tmp / 'config.json'
        config.write_text(json.dumps({'database': str(self.db), 'key': 'k' * 40, 'site': self.site + base, 'from': 'forum@example.org', 'team': ['Team@example.org'],
                                      'demo': True, 'review_all': False, 'delivery': 'outbox', 'outbox': str(self.tmp / 'outbox')}))
        # Even a test of the actual PHP mail() branch can only write to a local file.
        mailer = self.tmp / 'sendmail'
        mailer.write_text('#!/bin/sh\ncd "$(dirname "$0")" || exit 1\ncat > message.eml\nsleep 0.15\ntest ! -f reject\n')
        mailer.chmod(0o700)
        (self.tmp / 'router.php').write_text("<?php if (ini_get('sendmail_path') !== __DIR__ . '/sendmail') exit; "
                                             f"require $_SERVER['DOCUMENT_ROOT'] . '{base}/forum/index.php';")
        log = (self.tmp / 'php.log').open('w')
        server = subprocess.Popen(['php', '-d', f'sendmail_path={mailer}', '-S', f'127.0.0.1:{port}', '-t', str(web), str(self.tmp / 'router.php')], stdout=log, stderr=log,
                                  env=dict(os.environ, LEAD_FORUM_CONFIG=str(config)))
        self.addCleanup(log.close)
        self.addCleanup(server.wait)
        self.addCleanup(server.terminate)
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            if server.poll() is not None:
                self.fail(f'PHP test server exited during startup (status {server.returncode})')
            try:
                socket.create_connection(('127.0.0.1', port), 1).close()
                break
            except OSError:
                time.sleep(.05)
        else:
            self.fail('PHP test server did not start within 20 seconds')

    def mails(self, to=None):
        out = [p.read_text() for p in sorted((self.tmp / 'outbox').iterdir())]
        return [m for m in out if to is None or m.startswith(f'To: {to}\n')]

    def code(self, to):
        return re.search(r'Your code: (\d{6})', self.mails(to)[-1])[1]

    def signed_in(self, email, name):
        v = Visitor(self.site)
        v('/forum/sign-in/', email=email)
        self.assertEqual(v('/forum/code/', code=self.code(email))[0], 200)
        v('/forum/account/', first=name, mail='1')
        return v

    def asked(self, email='anna@example.org', title='Why does the import stay empty?', body='No error at all.'):
        v = Visitor(self.site)
        status, at, page, _ = v('/forum/ask/', title=title, body=body, name='Anna', email=email)
        self.assertEqual((status, at.split('?')[0]), (200, '/forum/code/'), page)
        status, at, page, _ = v('/forum/code/', code=self.code(email))
        self.assertEqual(status, 200)
        return v, at.split('#')[0], page

    def post_id(self, page, n=-1):
        return re.findall(r'id="p(\d+)"', page)[n]

    def do(self, visitor, what, at, n=-1, there=True, **more):
        """presses a button of the post, with what stands in the form"""
        page = visitor(at)[2]
        post = self.post_id(page, n)
        self.assertEqual(f'value="{what}"' in page.split(f'id="p{post}"')[1].split('</article>')[0], there, f'the button {what}')
        return visitor('/forum/do/', what=what, post=post, seen=self.seen(visitor, at, post), **more)

    def leave(self, who):
        sure = re.search(r'name="sure" value="(\d+)"', who('/forum/forget/', posts='1')[2])[1]
        return who('/forum/forget/', posts='1', sure=sure)

    def seen(self, who, at, post):
        found = re.search(rf'name="post" value="{post}"><input type="hidden" name="seen" value="([^"]+)"', who(at)[2])
        return found[1] if found else '1-live'

    def configure(self, **settings):
        path = self.tmp / 'config.json'
        path.write_text(json.dumps({**json.loads(path.read_text()), **settings}))

    def test_pairing_is_required_for_privileges_and_codes_cannot_be_reused(self):
        if not (ROOT / 'server/forum/vendor/autoload.php').is_file() and os.environ.get('LEAD_REQUIRE_INTEGRATION') != '1':
            self.skipTest('composer install in server/forum')
        email = 'team@example.org'
        self.configure(demo=False, review_all=True, admins=[email])
        before = self.signed_in(email, 'Candidate')
        self.assertNotIn('?show=held', before('/forum/')[2])
        self.assertEqual(before('/forum/app/admin/')[0], 403)
        self.asked()
        self.assertEqual(len(self.mails(email)), 1, 'candidate has received a moderation alert')
        seed, otp = json.loads(subprocess.check_output(['php', '-r',
            r'''require 'vendor/autoload.php'; $t=\OTPHP\TOTP::generate(secretSize: 20); echo json_encode([$t->getSecret(),$t->now()]);'''],
            cwd=ROOT / 'server/forum'))
        keyfile = self.tmp / 'authenticators.json'
        keyfile.write_text(json.dumps({email: seed}))
        keyfile.chmod(0o644)
        self.assertEqual(before('/forum/')[0], 503)
        keyfile.chmod(0o600)
        self.assertEqual(before('/forum/account/')[1], '/forum/sign-in/')
        team = Visitor(self.site)
        team('/forum/sign-in/', email=email)
        code = self.code(email)
        self.assertEqual(team('/forum/code/', code=code)[0], 400)
        self.assertEqual(team('/forum/app/admin/')[0], 403)
        self.assertIn('?show=held', team('/forum/code/', code=code, otp=otp)[2])
        self.assertEqual(team('/forum/app/admin/')[0], 200)
        other = Visitor(self.site)
        other('/forum/sign-in/', email=email)
        self.assertEqual(other('/forum/code/', code=self.code(email), otp=otp)[0], 400)
        self.assertNotIn('?show=held', other('/forum/')[2])
        keyfile.unlink()
        self.assertEqual(team('/forum/account/')[1], '/forum/sign-in/')
        self.assertEqual(team('/forum/app/admin/')[0], 403)

    def test_reports_and_member_edits_go_to_review(self):
        self.configure(review_all=True)
        anna, at, _ = self.asked()
        team = self.signed_in('team@example.org', 'Team')
        guest = Visitor(self.site)
        self.do(team, 'approve', at)
        self.assertIn('Sign in to report', guest(at)[2])
        for _ in range(2):
            self.do(anna, 'report', at)
        reports = [m for m in self.mails() if 'A forum post was reported' in m]
        self.assertEqual(len(reports), 1)
        self.assertNotIn('Why does', reports[0])
        self.assertIn('Why does', team('/forum/?show=held')[2])
        self.assertNotIn('Reported for review', guest(at)[2])
        self.assertEqual(anna('/forum/do/', post='1', what='dismiss')[0], 403)
        self.do(team, 'dismiss', at)
        self.assertNotIn('Why does', team('/forum/?show=held')[2])
        anna('/forum/1/answer/', body='Another update.')
        self.assertNotIn('Another update.', guest(at)[2])
        anna('/forum/edit/?post=1', title='New private title', body='Private detail', seen='1')
        self.assertEqual(guest(at)[0], 404)
        self.assertNotIn('New private title', guest('/forum/')[2])
        self.assertNotIn('Private detail', ''.join(self.mails()))
        self.assertNotIn('New private title', ''.join(self.mails()))
        self.assertIn('New private title', team('/forum/?show=held')[2])
        with sqlite3.connect(self.db) as db:
            self.assertEqual(list(db.execute('SELECT action FROM audit ORDER BY rowid')), [('sign-in',), ('approve',), ('dismiss',)])
        events = json.loads(self.care('audit'))
        self.assertEqual([e['action'] for e in events], ['dismiss', 'approve', 'sign-in'])
        for event in events:
            self.assertEqual(set(event), {'utc', 'actor', 'action', 'target'})
            self.assertRegex(event['utc'], r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$')
            self.assertIsInstance(event['actor'], int)
            self.assertIsInstance(event['target'], int)

    def test_fresh_sign_in_idle_limit_and_absolute_lifetime(self):
        anna, at, _ = self.asked()
        team = self.signed_in('team@example.org', 'Team')
        with sqlite3.connect(self.db) as db:
            db.execute("UPDATE sessions SET started=started-601")
        self.assertIn('Please sign in again', self.do(team, 'block', at)[2])
        with sqlite3.connect(self.db) as db:
            db.execute("UPDATE sessions SET seen=seen-1801")
        self.assertEqual(team('/forum/account/')[1], '/forum/sign-in/')
        self.assertEqual(anna('/forum/account/')[1], '/forum/account/')
        team = self.signed_in('team@example.org', 'Team')
        with sqlite3.connect(self.db) as db:
            db.execute("UPDATE sessions SET started=started-28801")
        self.assertEqual(team('/forum/account/')[1], '/forum/sign-in/')
        with sqlite3.connect(self.db) as db:
            db.execute("UPDATE sessions SET started=started-2592001")
        self.assertEqual(anna('/forum/account/')[1], '/forum/sign-in/')

    def test_logout_everywhere_revokes_other_devices_and_pending_codes(self):
        email = 'anna@example.org'
        one, two = [self.signed_in(email, 'Anna') for _ in range(2)]
        pending = Visitor(self.site)
        pending('/forum/sign-in/', email=email)
        code = self.code(email)
        self.assertIn('Sign out everywhere', one('/forum/account/')[2])
        one('/forum/sign-out/', everywhere='1')
        for v in (one, two):
            self.assertEqual(v('/forum/account/')[1], '/forum/sign-in/')
        self.assertEqual(pending('/forum/code/', code=code)[0], 410)

    def test_daily_copy_excludes_login_state_and_health_catches_failures(self):
        self.asked()
        Visitor(self.site)('/forum/ask/', email='other@example.org', name='Sam', title='Waiting for code', body='Unconfirmed')
        self.care()
        copy, = self.tmp.glob('backup-*.sqlite')
        with sqlite3.connect(copy) as db:
            for table in ('sessions', 'codes', 'rates'):
                self.assertEqual(db.execute('SELECT COUNT(*) FROM ' + table).fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM posts').fetchone()[0], 1)
        self.assertEqual(json.loads(self.care('check'))['issues'], [])
        (self.tmp / 'mail-failed').touch()
        with self.assertRaises(subprocess.CalledProcessError) as error:
            self.care('check')
        self.assertIn('mail handoff failed', error.exception.stdout.decode())
        self.assertNotIn('example.org', error.exception.stdout.decode())

    def test_encrypted_recovery_in_an_isolated_folder(self):
        import tarfile
        if not shutil.which('openssl') and os.environ.get('LEAD_REQUIRE_INTEGRATION') != '1':
            self.skipTest('OpenSSL for backup encryption')
        anna, at, _ = self.asked()
        self.care()
        self.leave(anna)
        key, cert, archive = (self.tmp / name for name in ('test.key', 'test.crt', 'test.cms'))
        subprocess.run(['openssl', 'req', '-newkey', 'rsa:2048', '-nodes', '-x509', '-days', '1',
                        '-subj', '/CN=Disposable recovery test', '-keyout', key, '-out', cert], check=True, capture_output=True)
        cmd = [sys.executable, ROOT / 'tools/forum_backup.py', self.tmp, cert, archive]
        subprocess.run(cmd, check=True, capture_output=True)
        self.assertEqual(archive.stat().st_mode & 0o777, 0o600)
        self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0, 'archive replaced')
        isolated = self.tmp / 'restore'
        isolated.mkdir(mode=0o700)
        recovered = isolated / 'test.tar.gz'
        subprocess.run(['openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER', '-in', archive,
                        '-recip', cert, '-inkey', key, '-out', recovered], check=True, capture_output=True)
        with tarfile.open(recovered) as bundle:
            copy, = self.tmp.glob('backup-*.sqlite')
            self.assertEqual(set(bundle.getnames()), {copy.name, 'ids', 'gone.log'})
            for member in bundle.getnames():
                (isolated / member).write_bytes(bundle.extractfile(member).read())
        self.db = isolated / 'forum.sqlite'
        self.configure(database=str(self.db))
        self.care('restore', isolated / copy.name)
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM people').fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM posts').fetchone()[0], 0)
        self.assertEqual(Visitor(self.site)(at)[0], 404)

    def test_maintenance_and_activation_are_independent_of_links(self):
        v = Visitor(self.site)
        (self.tmp / 'maintenance').touch()
        self.assertEqual(v('/forum/')[0], 503)
        self.assertFalse(self.db.exists())
        (self.tmp / 'maintenance').unlink()
        self.configure(delivery='mail', demo=False)
        self.assertEqual(v('/forum/')[0], 503)
        self.configure(enabled=True)
        self.assertEqual(v('/forum/')[0], 503)
        self.assertFalse(self.db.exists())

    def test_production_requires_an_approved_notice_and_an_active_shell(self):
        v = Visitor(self.site)
        self.assertEqual(v('/forum/')[0], 200)
        self.configure(delivery='mail', demo=False, enabled=True, review_all=True)
        keys = self.tmp / 'authenticators.json'
        keys.write_text(json.dumps({'team@example.org': 'A' * 32}))
        keys.chmod(0o600)
        shell = self.tmp / 'web/forum-shell/index.html'
        notice = self.tmp / 'web/privacy-policy/index.html'
        notice.parent.mkdir()
        notice.write_text('<h2 data-forum-privacy=pending>Forum</h2>')
        shell.write_text(SHELL.replace('<main>', '<main data-forum-active=yes>'))
        self.assertEqual(v('/forum/')[0], 503)
        notice.write_text('<h2 data-forum-privacy=approved>Forum</h2>')
        if (self.tmp / 'web/forum/vendor/autoload.php').is_file():
            self.assertEqual(v('/forum/')[0], 200)
        self.configure(alerts=[])
        self.assertEqual(v('/forum/')[0], 503)
        self.configure(alerts=['team@example.org'])
        shell.write_text(SHELL)
        self.assertEqual(v('/forum/')[0], 503)

    def test_upgrade_ends_old_sessions_and_preserves_posts(self):
        anna, at, _ = self.asked()
        with sqlite3.connect(self.db) as db:
            db.executescript('PRAGMA user_version=8; DROP TABLE reports; DROP TABLE audit; DROP TABLE used_steps;')
        self.assertEqual(anna('/forum/account/')[1], '/forum/sign-in/')
        self.assertIn('Why does', self.signed_in('anna@example.org', 'Anna')(at)[2])
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0], 11)

    def test_version_9_upgrade_preserves_signed_in_members_and_their_questions(self):
        anna, at, _ = self.asked()
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.executescript('ALTER TABLE topics DROP COLUMN category; ALTER TABLE topics DROP COLUMN illustrations; PRAGMA user_version=9;')
        self.assertEqual(anna('/forum/account/')[1], '/forum/account/')
        self.assertIn('No error at all.', anna(at)[2])
        mine = anna('/forum/app/?view=mine')[2]
        self.assertIn('data-question="1"', mine)
        self.assertNotIn('app-pictures', mine)
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0], 11)
            self.assertEqual(db.execute('SELECT category, illustrations FROM topics WHERE id=1').fetchone(), ('', 0))

    def test_from_a_question_to_its_solution(self):
        anna, at, page = self.asked()
        self.assertRegex(at, r'^/forum/1/$')
        self.assertIn('Only you and the team can see this', page)
        self.assertIn('Why does the import', anna('/forum/')[2], 'the author does not find it again')
        guest, team = Visitor(self.site), self.signed_in('team@example.org', 'Team')
        self.assertEqual(guest(at)[0], 404, 'the first post of a new member is public at once')
        self.assertNotIn('import stay empty', guest('/forum/')[2])
        notice = self.mails('team@example.org')[0]
        self.assertIn('A forum post needs review', notice)
        for word in ('Why does', 'No error at all', 'Anna', 'why-does'):
            self.assertNotIn(word, notice)
        self.assertIn('Publish', team(at)[2])
        self.do(team, 'approve', at)
        self.assertEqual(len(self.mails('team@example.org')), 2, 'the team hears again of what it published itself')
        status, _, page, headers = guest(at)
        self.assertEqual(status, 200)
        self.assertIn('<title>Why does the import stay empty? – Lead-DBS</title>', page)
        self.assertIn(f'<link rel="canonical" href="{self.site}{at}">', page)
        self.assertNotIn('noindex', page)
        self.assertNotIn('og:title', page)
        self.assertNotIn('anna@example.org', page)
        self.assertIn("script-src 'self' 'sha256-", headers['Content-Security-Policy'])
        page = team('/forum/1/answer/', body='Unpack the ZIP file first.')[2]
        mail = self.mails('anna@example.org')[-1]
        self.assertIn('Subject: New answer on the Lead-DBS forum', mail)
        self.assertNotIn('Why does', mail)
        self.assertNotIn('Unpack the ZIP', mail)
        answer = self.post_id(page)
        self.assertEqual(guest('/forum/do/', what='solve', post=answer)[1], '/forum/sign-in/')
        self.assertIn('Solution', self.do(anna, 'solve', at)[2])
        self.assertIn('Solved', guest('/forum/')[2])
        self.assertNotIn('import stay empty', guest('/forum/?show=open')[2])
        # her next question needs nobody's approval
        anna('/forum/ask/', title='How do I export the coordinates?', body='As a table.')
        self.assertIn('How do I export', guest('/forum/')[2])
        found = json.loads(guest('/forum/similar', q='import folder stays empty')[2])
        self.assertEqual([t['url'] for t in found], ['/manual/common-questions/#images', at], 'the common question stands first')
        page = guest('/forum/?q=import')[2]
        self.assertLess(page.index('Why do my images not import?'), page.index('Why does the import stay empty?'))
        self.assertIn(at, guest('/forum/sitemap.xml')[2])
        # the link in the email ends the emails, by a button
        link = html.unescape(re.search(r'(/forum/quiet/\S+)', mail)[1])
        self.assertIn('Stop these emails', guest(link)[2])
        before = len(self.mails('anna@example.org'))
        team('/forum/1/answer/', body='Still there?')
        self.assertEqual(len(self.mails('anna@example.org')), before + 1)
        guest('/forum/quiet/', **dict(urllib.parse.parse_qsl(link.split('?')[1])))
        team('/forum/1/answer/', body='Closing this.')
        self.assertEqual(len(self.mails('anna@example.org')), before + 1)

    def test_what_people_write_stays_text(self):
        body = '<script>alert(1)</script> [x](javascript:alert(1)) [y](https://a.org/"onclick=alert(1)) `<b>`\n\n```\n<img src=x>\n```'
        _, _, page = self.asked(title='<img src=x onerror=alert(1)> in a title', body=body)
        main = page.split('<main>')[1]
        for bad in ('<script', '<img', '<b>x', 'href="javascript', '"onclick'):
            self.assertNotIn(bad, main)
        self.assertIn('&lt;script&gt;', main)

    def test_nobody_acts_for_somebody_else(self):
        anna, at, page = self.asked()
        post = self.post_id(page)
        ben = self.asked('ben@example.org', 'Which MATLAB version do I need?')[0]
        for what in ('edit', 'delete', 'hide', 'approve', 'block'):
            self.assertEqual(ben('/forum/do/', what=what, post=post)[0], 403, what)
        self.assertEqual(anna('/forum/do/', what='approve', post=post)[0], 403)
        self.assertEqual(ben(f'/forum/edit/?post={post}', title='Something else entirely', body='x')[0], 403)
        # a form on another site, with her cookies
        anna.origin = 'https://evil.example'
        self.assertEqual(anna('/forum/do/', what='delete', post=post)[0], 403)
        anna.origin = self.site
        self.assertIn('No error at all', anna(at)[2])

    def code_challenge(self, page):
        # Both Verify and Resend must identify the same generation of this code.
        verify, resend = re.findall(r'name="challenge" value="([^"]+)"', page)
        self.assertEqual(verify, resend)
        return html.unescape(verify)

    def test_stale_code_and_resend_forms_leave_the_current_sign_in_alone(self):
        for change in ('resend', 'switch address'):
            with self.subTest(change=change):
                v = Visitor(self.site)  # two tabs share these cookies but retain their own forms
                email = 'anna@example.org'
                old = self.code_challenge(v('/forum/sign-in/', email=email)[2])
                first = self.code(email)
                if change == 'resend':
                    page = v('/forum/code/', again='1', challenge=old)[2]
                else:
                    email = 'ben@example.org'
                    page = v('/forum/sign-in/', email=email)[2]
                current = self.code_challenge(page)
                self.assertNotEqual(old, current)
                delivered = self.mails()
                self.assertEqual(v('/forum/code/', code=first, challenge=old)[0], 409)
                self.assertEqual(v('/forum/code/', again='1', challenge=old)[0], 409)
                self.assertEqual(self.mails(), delivered)
                with contextlib.closing(sqlite3.connect(self.db)) as db:
                    self.assertEqual(db.execute('SELECT tries FROM codes WHERE email=?', (email,)).fetchall(), [(0,)])
                status, at, page, _ = v('/forum/code/', code=self.code(email), challenge=current)
                self.assertEqual((status, at), (200, '/forum/account/'))
                self.assertIn(email, page)

    def test_incomplete_code_does_not_spend_attempts(self):
        v, email = Visitor(self.site), 'anna@example.org'
        challenge = self.code_challenge(v('/forum/sign-in/', email=email)[2])
        for incomplete in ('123', '      ', '123  4'):
            self.assertEqual(v('/forum/code/', code=incomplete, challenge=challenge)[0], 400)
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('SELECT tries FROM codes').fetchall(), [(0,)])
            self.assertEqual(db.execute("SELECT COUNT(*) FROM rates WHERE what LIKE 'enter:%'").fetchone()[0], 0)
        code = self.code(email)
        self.assertEqual(v('/forum/code/', code=code[:3] + ' ' + code[3:], challenge=challenge)[1], '/forum/account/')

    def test_sign_in_can_continue_a_pending_code_without_another_email(self):
        v, email = Visitor(self.site), 'anna@example.org'
        self.assertNotIn('href="/forum/code/"', v('/forum/sign-in/')[2])
        original = self.code_challenge(v('/forum/sign-in/', email=email)[2])
        self.assertIn('href="/forum/code/"', v('/forum/sign-in/')[2])
        self.assertEqual(self.code_challenge(v('/forum/code/')[2]), original)
        self.assertEqual(len(self.mails(email)), 1)
        self.assertEqual(v('/forum/code/', code=self.code(email), challenge=original)[1], '/forum/account/')

    def test_resend_renews_login_but_not_the_draft_lifetime(self):
        for cleanup in (False, True):
            with self.subTest(cleanup=cleanup):
                v, email = Visitor(self.site), 'anna@example.org'
                v('/forum/ask/', title='Where is my template?', body='Unsent text.', name='Anna', email=email)
                with contextlib.closing(sqlite3.connect(self.db)) as db, db:
                    db.execute("UPDATE codes SET created=created-86340, draft=json_set(draft,'$.at',created-86340)")
                cookie, = [c for c in v.jar if c.name == 'lead_forum_code']
                cookie.expires = int(time.time()) + 60
                expired = v('/forum/code/')[2]
                token = re.search(r'name="challenge" value="([^"]+)"', expired)[1]
                page = v('/forum/code/', again='1', challenge=html.unescape(token))[2]
                current = self.code_challenge(page)
                renewed, = [c for c in v.jar if c.name == cookie.name]
                self.assertGreater(renewed.expires, time.time() + 19 * 60)
                # Cross the draft's one-day deadline while the replacement code is still fresh.
                with contextlib.closing(sqlite3.connect(self.db)) as db, db:
                    db.execute("UPDATE codes SET draft=json_set(draft,'$.at',json_extract(draft,'$.at')-120)")
                if cleanup:
                    self.care()
                self.assertEqual(v('/forum/code/', code=self.code(email), challenge=current)[0], 200)
                self.assertEqual(v('/forum/account/')[1], '/forum/account/')
                self.assertEqual(v('/forum/draft/')[0], 404)
                with contextlib.closing(sqlite3.connect(self.db)) as db:
                    self.assertEqual(db.execute('SELECT COUNT(*) FROM posts').fetchone()[0], 0)

    def test_overlapping_resends_make_one_mail_handoff(self):
        # A second connection resends while the first is inside its sender, without a timing race.
        probe = r'''
            use LeadForum\Forum;
            require 'Text.php';
            require 'Forum.php';
            $config = Forum::config($argv[1], '');
            $a = new Forum($config);
            $b = new Forum($config);
            $id = $a->code('anna@example.org', 'Anna', ['title' => 'Where is my template?', 'body' => 'Draft'])['id'];
            $sent = [];
            $status = null;
            $a->again($id, function ($email, $code) use ($b, $id, &$sent, &$status) {
                $sent[] = $code;
                try {
                    $b->again($id, function ($email, $code) use (&$sent) { $sent[] = $code; });
                } catch (LeadForum\Problem $e) {
                    $status = $e->status;
                }
            });
            echo json_encode([$status, count($sent), $b->enter($id, $sent[0])['draft']['body']]);
        '''
        result = subprocess.check_output(['php', '-r', probe, self.tmp / 'config.json'], cwd=ROOT / 'server/forum', timeout=10)
        self.assertEqual(json.loads(result), [409, 1, 'Draft'])


    def test_shared_network_resends_and_retry_after(self):
        for i in range(6):
            v = Visitor(self.site)
            address = f'lab{i}@example.org'
            self.assertEqual(v('/forum/sign-in/', email=address)[0], 200)
            self.assertEqual(v('/forum/code/', again='1')[0], 200)
        for _ in range(3):
            self.assertEqual(v('/forum/code/', again='1')[0], 200)
        code = self.code(address)
        status, _, page, headers = v('/forum/code/', again='1')
        self.assertEqual(status, 429)
        self.assertTrue(0 < int(headers['Retry-After']) <= 3600)
        self.assertIn('Try again in', page)
        self.assertIn('still enter the current code', page)
        self.assertEqual(len(self.mails(address)), 5)
        self.assertEqual(v('/forum/code/', code=code)[0], 200)
        with sqlite3.connect(self.db) as db:
            # One email, network and site counter per accepted request, none for the refusal.
            self.assertEqual(db.execute("SELECT COUNT(*) FROM rates WHERE what LIKE 'code:%'").fetchone()[0], 15 * 3)
        for i in range(45):
            self.assertEqual(Visitor(self.site)('/forum/sign-in/', email=f'other{i}@example.org')[0], 200)
        self.assertEqual(Visitor(self.site)('/forum/sign-in/', email='next@example.org')[0], 429)
        with sqlite3.connect(self.db) as db:
            db.execute('UPDATE rates SET at = at - 3601')
        self.assertEqual(Visitor(self.site)('/forum/sign-in/', email='next@example.org')[0], 200)

    def test_codes(self):
        v = Visitor(self.site)
        v('/forum/sign-in/', email='anna@example.org')
        right = self.code('anna@example.org')
        wrong = '000000' if right != '000000' else '111111'
        status, _, page, _ = Visitor(self.site)('/forum/code/', code=right)
        self.assertEqual(status, 410, 'the code works in another browser')
        self.assertIn('allow cookies', page)
        self.assertNotIn('anna@example.org', page)
        for _ in range(6):
            self.assertEqual(v('/forum/code/', code=wrong)[0], 400)
        page = v('/forum/code/')[2]
        self.assertIn('Too many incorrect attempts', page)
        self.assertIn('Send a new code', page)
        self.assertNotIn('name="code"', page)
        self.assertEqual(v('/forum/code/', code=right)[0], 410, 'the code can be guessed on')
        self.assertNotIn(right.encode(), self.db.read_bytes())
        for _ in range(4):
            v('/forum/sign-in/', email='anna@example.org')
        self.assertEqual(v('/forum/sign-in/', email='anna@example.org')[0], 429)

    def test_bots_and_mistakes(self):
        v = Visitor(self.site)
        self.assertEqual(v('/forum/ask/', title='Buy these cheap pills now', body='x', name='B', email='b@example.org', website='x')[1], '/forum/')
        self.assertEqual(self.mails(), [])
        for form, field in (({'title': 'short'}, 'title'), ({'email': 'nobody'}, 'email'), ({'name': 'a@b.org'}, 'name'), ({'body': ' '}, 'body')):
            status, _, page, _ = v('/forum/ask/', **{'title': 'Why is it not calculated?', 'body': 'Kept words', 'name': 'B', 'email': 'b@example.org', **form})
            self.assertEqual(status, 400)
            self.assertIn(f'id="{field}-wrong"', page)
        self.assertIn('Why is it not calculated?', page, 'what was typed is lost')
        for path in ('/forum/99/', '/forum/nothing/', '/forum/1x/'):
            self.assertEqual(v(path)[0], 404)

    def test_the_team_blocks_and_a_member_leaves(self):
        ben, at, page = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'approve', at)
        team('/forum/1/answer/', body='An answer that stays.')
        self.assertIn('Delete your account?', ben('/forum/forget/', posts='1')[2])
        self.assertEqual(self.leave(ben)[1], '/forum/')
        page = Visitor(self.site)(at)
        self.assertEqual(page[0], 200)
        self.assertNotIn('No error at all', page[2])
        self.assertIn('An answer that stays', page[2])
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM people WHERE email = 'ben@example.org'").fetchone()[0], 0)
        spam, at, page = self.asked('spam@example.org', 'Look at this wonderful offer')
        self.assertIn('Block Anna?', self.do(team, 'block', at)[2])
        self.assertIn('Blocked.', self.do(team, 'block', at, sure='1')[2])
        self.assertEqual(spam(at)[0], 404)
        spam('/forum/sign-in/', email='spam@example.org')
        self.assertEqual(spam('/forum/code/', code=self.code('spam@example.org'))[0], 403)
        # the team finds it again and can change its mind
        self.assertIn('wonderful offer', team('/forum/?show=hidden')[2])
        self.assertNotIn('wonderful offer', spam('/forum/?show=hidden')[2])
        self.do(team, 'delete', at, sure='1')
        page = team('/forum/?show=hidden')[2]
        self.assertIn('spam@example.org', page)
        person = re.search(r'name="person" value="(\d+)"', page)[1]
        self.assertEqual(Visitor(self.site)('/forum/unblock/', person=person)[1], '/forum/sign-in/')
        team('/forum/unblock/', person=person)
        spam('/forum/sign-in/', email='spam@example.org')
        self.assertEqual(spam('/forum/code/', code=self.code('spam@example.org'))[0], 200)

    def test_an_old_page_does_nothing_to_something_else(self):
        _, at, page = self.asked('ben@example.org')
        team, old = self.signed_in('team@example.org', 'Team'), self.post_id(page)
        self.assertIn('Delete this question', self.do(team, 'delete', at)[2])
        self.do(team, 'delete', at, sure='1')
        _, new, page = self.asked('cleo@example.org', 'Another question altogether')
        self.assertNotEqual((new, self.post_id(page)), (at, old), 'a number is given twice')
        self.assertEqual(team('/forum/do/', what='delete', post=old, seen='1-held-1', sure='1')[0], 404)
        self.assertEqual(team(new)[0], 200)

    def test_nobody_publishes_or_overwrites_what_they_have_not_seen(self):
        ben, at, page = self.asked('ben@example.org')
        team, post = self.signed_in('team@example.org', 'Team'), self.post_id(page)
        before = self.seen(team, at, post)
        ben(f'/forum/edit/?post={post}', title='Changed while the team was reading', body='With a name in it.', seen='1')
        page = team('/forum/do/', what='approve', post=post, seen=before)[2]
        self.assertIn('changed in the meantime', page)
        self.assertIn('With a name in it.', page)
        self.assertEqual(Visitor(self.site)(at)[0], 404)
        status, _, page, _ = team(f'/forum/edit/?post={post}', title='What the team wants to write', body='Mine', seen='1')
        self.assertEqual(status, 409)
        self.assertIn('Mine</textarea>', page)
        self.assertIn('With a name in it.', page)
        self.assertIn('Changed while the team', page.split('The text now')[1])
        # somebody else of the team hid it; the page with "Publish" is still open
        before = self.seen(team, at, post)
        self.do(team, 'hide', at)
        self.assertIn('changed in the meantime', team('/forum/do/', what='approve', post=post, seen=before)[2])
        self.assertEqual(Visitor(self.site)(at)[0], 404)
        self.assertEqual(self.do(team, 'approve', at)[0], 200)
        self.assertEqual(Visitor(self.site)(at)[0], 200)
        # an answer came while somebody was asked whether to delete the question with all its answers
        before = self.seen(team, at, post)
        team('/forum/1/answer/', body='An answer in the meantime.')
        self.assertIn('An answer in the meantime.', team('/forum/do/', what='delete', post=post, seen=before, sure='1')[2])

    def test_what_an_author_deleted_stays_deleted(self):
        ben, at, page = self.asked('ben@example.org', body='Words he regrets.')
        team, post = self.signed_in('team@example.org', 'Team'), self.post_id(page)
        self.do(team, 'approve', at)
        team('/forum/1/answer/', body='An answer.')
        self.leave(ben)
        status, _, page, _ = team(f'/forum/edit/?post={post}', title='Why does the import stay empty?', body='Words he regrets.', seen='1')
        self.assertEqual(status, 409)
        self.assertNotIn('regrets', Visitor(self.site)(at)[2])

    def test_a_question_that_goes_while_somebody_answers(self):
        _, at, _ = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'approve', at)
        cleo = Visitor(self.site)
        cleo('/forum/1/answer/', body='An hour of thought.', name='Cleo', email='cleo@example.org')
        self.do(team, 'hide', at)
        page = cleo('/forum/code/', code=self.code('cleo@example.org'))[2]
        self.assertIn('An hour of thought.</textarea>', page)
        self.assertIn('An hour of thought.</textarea>', cleo('/forum/1/answer/', body='An hour of thought.')[2])

    def test_the_question_about_an_account_belongs_to_it(self):
        ben = self.signed_in('ben@example.org', 'Ben')
        self.assertIn('ben@example.org', ben('/forum/forget/', posts='')[2])
        self.assertIn('Delete your account?', ben('/forum/forget/', sure='99')[2])
        self.assertEqual(ben('/forum/account/')[1], '/forum/account/')

    def test_a_hidden_question_is_silent(self):
        ben, at, _ = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'approve', at)
        cleo = self.signed_in('cleo@example.org', 'Cleo')
        cleo('/forum/1/answer/', body='A first answer, which waits.')
        self.do(team, 'hide', at, n=0)
        before = len(self.mails('ben@example.org'))
        self.assertEqual(team('/forum/1/answer/', body='Words for nobody.')[0], 409)
        self.do(team, 'approve', at, there=False)
        self.assertEqual(len(self.mails('ben@example.org')), before)
        self.do(team, 'approve', at, n=0)
        self.assertEqual(len(self.mails('ben@example.org')), before, 'what comes back is told as new')
        self.do(team, 'approve', at)
        self.assertEqual(len(self.mails('ben@example.org')), before + 1)

    def test_a_new_code_keeps_the_question(self):
        v = Visitor(self.site)
        v('/forum/ask/', title='Why does the import stay empty?', body='No error at all.', name='Anna', email='anna@example.org')
        first = self.code('anna@example.org')
        with sqlite3.connect(self.db) as db:
            db.execute('UPDATE codes SET created = created - 3600')
        page = v('/forum/code/')[2]
        self.assertIn('Your code expired', page)
        self.assertIn('Send a new code', page)
        self.assertNotIn('name="code"', page)
        self.assertEqual(v('/forum/code/', code=first)[0], 410)
        self.assertIn('We sent you a new code', v('/forum/code/', again='1')[2])
        self.assertEqual(v('/forum/code/', code=first)[0], 400)
        self.assertEqual(v('/forum/code/', code=self.code('anna@example.org'))[1].split('#')[0], '/forum/1/')
        self.assertIn('Anna', v('/forum/1/')[2])

    def test_failed_resend_preserves_original_code_attempts_and_question(self):
        v = Visitor(self.site)
        v('/forum/ask/', title='Why does the import stay empty?', body='No error at all.', name='Anna', email='anna@example.org')
        first = self.code('anna@example.org')
        self.assertEqual(v('/forum/code/', code='000000' if first != '000000' else '111111')[0], 400)
        (self.tmp / 'outbox').rename(self.tmp / 'full')
        status, _, page, _ = v('/forum/code/', again='1')
        self.assertEqual(status, 503)
        self.assertIn('couldn’t send', page)
        self.assertIn('name="code"', page)
        (self.tmp / 'full').rename(self.tmp / 'outbox')
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('SELECT tries FROM codes').fetchall(), [(1,)])
        self.assertEqual(v('/forum/code/', code=first)[1], '/forum/1/')
        self.assertEqual(v('/forum/code/', code=first)[0], 410)
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('SELECT body FROM posts').fetchall(), [('No error at all.',)])

    def test_slow_mail_handoff_and_rejected_resend(self):
        self.doCleanups()
        self.setUp('/dev')
        shell = self.tmp / 'web/dev/forum-shell/index.html'
        shell.write_text(SHELL.replace('<main>', '<main class="preview-banner">'))
        self.configure(delivery='mail', demo=False, review_all=True, envelope_sender=True)
        headers = {'Origin': self.site, 'Content-Type': 'application/x-www-form-urlencoded'}
        with contextlib.closing(http.client.HTTPConnection(urllib.parse.urlsplit(self.site).netloc, timeout=10)) as client:
            client.request('POST', '/dev/forum/sign-in/', 'email=reader%40example.org', headers)
            with client.getresponse() as r:
                self.assertEqual((r.status, r.getheader('Location')), (303, '/dev/forum/code/'))
                timing = r.getheader('Server-Timing')
                self.assertRegex(timing, r'^mail;dur=\d+$')
                self.assertGreaterEqual(int(timing.split('=')[1]), 140)
                headers['Cookie'] = r.getheader('Set-Cookie').split(';', 1)[0]
            mail = message_from_bytes((self.tmp / 'message.eml').read_bytes(), policy=policy.default)
            self.assertEqual(mail['To'], 'reader@example.org')
            code = re.search(r'Your code: (\d{6})', mail.get_content())[1]
            stamp = re.search(r'Requested at \d\d:\d\d:\d\d UTC', mail.get_content())[0]
            self.assertIn(code, mail['Subject'])
            (self.tmp / 'reject').touch()
            client.request('GET', '/dev/forum/code/', headers=headers)
            with client.getresponse() as r:
                challenge = self.code_challenge(r.read().decode())
            client.request('POST', '/dev/forum/code/', 'again=1&challenge=' + challenge, headers)
            with client.getresponse() as r:
                self.assertEqual(r.status, 503)
                page = r.read().decode()
                self.assertIn(stamp, page)
                self.assertNotIn(code, page)
            client.request('POST', '/dev/forum/code/', 'code=' + code + '&challenge=' + challenge, headers)
            with client.getresponse() as r:
                self.assertEqual((r.status, r.getheader('Location')), (303, '/dev/forum/account/'))

    def test_search_reaches_everything_and_short_names(self):
        old = self.tmp / 'old.json'
        old.write_text(json.dumps([{'old': n, 'title': f'Which coregistration for case {n}?', 'posts': [{'body': 'A CT scan.', 'created': 1500000000 + n, 'team': False, 'answer': False}]} for n in range(1, 26)]))
        self.bring(old)
        v = Visitor(self.site)
        pages = [v('/forum/', q='coregistration', page=str(n))[2] for n in (1, 2)]
        found = [re.findall(r'for case (\d+)\?</span>', page) for page in pages]
        self.assertEqual([len(f) for f in found], [20, 5])
        self.assertEqual(found[0][0], '25', 'the newest stands first')
        self.assertEqual(len(set(found[0] + found[1])), 25)
        self.assertIn('form="forum-search" name="page" value="2"', pages[0])
        self.assertNotIn('?q=coregistration', pages[0])
        page = v('/forum/', q='unmatchedword')[2]
        self.assertIn('formaction="/forum/ask/"', page)
        self.assertNotIn('?title=', page)
        self.assertIn('value="unmatchedword"', v('/forum/ask/', q='unmatchedword', prefill='1')[2])
        self.assertIn('for case', v('/forum/?q=CT')[2])
        self.assertIn('for case', v('/forum/?q=ct')[2])
        self.assertNotIn('for case', v('/forum/?q=ca')[2])
        self.assertIn('Where is the VTA saved?', v('/forum/?q=stimulations')[2], 'a word of the answer finds a common question')

    def bring(self, file):
        subprocess.run(['php', ROOT / 'server/forum/import.php', file], check=True, capture_output=True, env=dict(os.environ, LEAD_FORUM_CONFIG=str(self.tmp / 'config.json')))

    def care(self, *more):
        return subprocess.run(['php', ROOT / 'server/forum/care.php', *map(str, more)], check=True, capture_output=True, cwd=self.tmp, env=dict(os.environ, LEAD_FORUM_CONFIG=str(self.tmp / 'config.json'))).stdout

    def test_a_copy_that_is_put_back(self):
        ben, at, page = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        spam, bad, _ = self.asked('spam@example.org', 'Hidden after the copy was made')
        self.do(team, 'approve', bad)
        cleo, stays, _ = self.asked('cleo@example.org', 'A question that is to stay')
        self.do(team, 'approve', stays)
        answer = self.post_id(team('/forum/3/answer/', body='The solution, for now.')[2])
        self.do(team, 'solve', stays)
        self.care()
        copy, = self.tmp.glob('backup-*.sqlite')
        time.sleep(1.1)
        self.leave(ben)
        self.do(team, 'hide', bad)
        self.do(team, 'delete', stays, sure='1')
        late, new, page = self.asked('dora@example.org', 'Written after the copy was made')
        late = self.post_id(page)
        os.utime(copy, (time.time() + 600,) * 2)   # the time of the file says nothing
        for wrong in ('missing.sqlite', 'config.json'):
            with self.assertRaises(subprocess.CalledProcessError):
                self.care('restore', self.tmp / wrong)
        self.assertIn('Written after', team(new)[2], 'a wrong name has cost the database')
        self.care('restore', copy)
        guest = Visitor(self.site)
        self.assertEqual(team('/forum/account/')[1], '/forum/sign-in/')
        self.assertEqual(guest(bad)[0], 404, 'what was hidden is public again')
        page = guest(stays)[2]
        self.assertNotIn('for now', page)
        self.assertNotIn('Solved', guest('/forum/')[2])
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            self.assertEqual([r[0] for r in db.execute('SELECT email FROM people ORDER BY id')], ['team@example.org', 'spam@example.org', 'cleo@example.org'])
        _, again, page = self.asked('ella@example.org', 'The first one after that')
        self.assertGreater(int(self.post_id(page)), int(late) + 900)
        self.assertFalse((self.tmp / 'closed').exists())
        old = time.time() - 8 * 86400
        for file in self.tmp.glob('*-*.sqlite*'):
            os.utime(file, (old, old))
        self.care()
        self.assertEqual(len(list(self.tmp.glob('*-*.sqlite*'))), 1, 'copies stay for longer than a week')

    def test_what_waits_or_is_hidden_shows_nowhere(self):
        _, at, page = self.asked('ben@example.org', 'Zebra question that waits', body='Zebra words that wait.')
        team = self.signed_in('team@example.org', 'Team')
        post = self.post_id(page)
        self.asked('spam@example.org', 'Another one that is public')
        self.do(team, 'approve', '/forum/2/')
        member = self.signed_in('cleo@example.org', 'Cleo')
        for state in ('held', 'hidden'):
            for who in (Visitor(self.site), member):
                asked = [('/forum/', {}), (at, {}), ('/forum/1/', {}), ('/forum/?q=zebra', {}), ('/forum/?show=held', {}), ('/forum/?show=hidden', {}),
                         ('/forum/?show=open', {}), ('/forum/sitemap.xml', {}), (f'/forum/edit/?post={post}', {}), ('/forum/similar', {'q': 'zebra question'}),
                         ('/forum/1/follow/', {'on': '1'}), ('/forum/1/answer/', {'body': 'x', 'name': 'X', 'email': 'x@example.org'}),
                         (f'/forum/edit/?post={post}', {'title': 'Mine from now on, all of it', 'body': 'x', 'seen': '1'})]
                asked += [('/forum/do/', {'what': what, 'post': post, 'seen': seen, 'sure': '1'}) for what in ('approve', 'hide', 'delete', 'block', 'solve', 'unsolve', 'edit')
                          for seen in ('1', f'1-{state}-{post}')]
                for path, form in asked:
                    with self.subTest(state=state, path=path, form=form):
                        status, url, text, _ = who(path, **form)
                        self.assertNotIn('zebra', ((url if url != path else '') + text).lower().replace('value="zebra"', '').replace('?q=zebra', '').replace('?title=zebra', ''))
            self.assertIn('Zebra words', team(at)[2])
            if state == 'held':
                self.do(team, 'hide', at)
        self.assertEqual(self.mails('cleo@example.org')[1:], [])
        for name in ('Lead-DBS Team', 'admin', 'New member'):
            self.assertIn('first-wrong', member('/forum/account/', first=name)[2])

    def test_words_that_were_never_confirmed(self):
        v = Visitor(self.site)
        # a mistake in the address: the member it belongs to gets a code, and none of the words
        v('/forum/ask/', title='Why does the import stay empty?', body='An hour of typing.', name='Anna', email='ben@example.org')
        ben = self.signed_in('ben@example.org', 'Ben')
        for path in ('/forum/', '/forum/account/', '/forum/draft/'):
            self.assertNotIn('An hour of typing', ben(path)[2])
        # the browser that wrote them has them still, for whoever signs in there, and sends nothing by itself
        v('/forum/sign-in/', email='anna@example.org')
        status, at, page, _ = v('/forum/code/', code=self.code('anna@example.org'))
        self.assertEqual((status, at), (200, '/forum/draft/'))
        for words in ('An hour of typing.</textarea>', 'has not been sent yet', 'Why does the import stay empty?', 'value="Anna"'):
            self.assertIn(words, page)
        self.assertEqual(self.mails('team@example.org'), [], 'it went out by itself')
        self.assertIn('An hour of typing.', v('/forum/draft/')[2], 'it can be looked at only once')
        self.assertEqual(v('/forum/code/')[0], 410, 'the code is used up')
        page = v('/forum/ask/', title='Why does the import stay empty?', body='An hour of typing.', name='Anna', kept='1')[2]
        self.assertIn('<b>Anna</b>', page)
        self.assertEqual(v('/forum/draft/')[0], 404)
        # an answer, for a question that goes; and the button beside it
        self.do(self.signed_in('team@example.org', 'Team'), 'approve', '/forum/1/')
        v = Visitor(self.site)
        v('/forum/1/answer/', body='Second.', name='Cleo', email='cleo@example.org')
        v('/forum/sign-in/', email='cleo@example.org')
        self.assertIn('Second.</textarea>', v('/forum/code/', code=self.code('cleo@example.org'))[2])
        # something else goes out in the meantime, a new code cannot be sent: it is still there
        v('/forum/ask/', title='Another question altogether', body='x', name='Cleo')
        self.assertIn('Second.</textarea>', v('/forum/draft/')[2])
        self.assertNotIn('/follow/', v('/forum/draft/')[2], 'a button beside it loses it')
        v = Visitor(self.site)
        v('/forum/1/answer/', body='Third.', name='Dora', email='dora@example.org')
        (self.tmp / 'outbox').rename(self.tmp / 'full')
        self.assertEqual(v('/forum/sign-in/', email='doris@example.org')[0], 503)
        (self.tmp / 'full').rename(self.tmp / 'outbox')
        self.assertEqual(v('/forum/code/')[0], 200, 'the first code is lost')
        v('/forum/sign-in/', email='doris@example.org')
        v('/forum/code/', code=self.code('doris@example.org'))
        self.care()   # the daily care leaves alone what is new
        self.assertIn('Third.</textarea>', v('/forum/draft/')[2])
        # whoever comes after her finds nothing
        v('/forum/sign-out/', x='1')
        v('/forum/sign-in/', email='ella@example.org')
        page = v('/forum/code/', code=self.code('ella@example.org'))
        self.assertEqual(page[1], '/forum/account/')
        self.assertEqual(v('/forum/draft/')[0], 404)
        # a new code doesn't make the day longer
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.execute('DELETE FROM rates')
            db.commit()
        v = Visitor(self.site)
        v('/forum/1/answer/', body='Fourth.', name='Finn', email='finn@example.org')
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.execute("UPDATE codes SET created = created - 80000, draft = json_set(draft, '$.at', json_extract(draft, '$.at') - 86401)")
            db.commit()
        v('/forum/code/', again='1')
        v('/forum/sign-in/', email='finn@example.org')
        self.assertEqual(v('/forum/code/', code=self.code('finn@example.org'))[1], '/forum/account/')
        self.care()
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM codes WHERE draft IS NOT NULL').fetchone()[0], 0, 'it is kept for longer than two days')

    def test_nothing_goes_out_under_another_account(self):
        old = {}
        for email, name in (('anna@example.org', 'Anna'), ('team@example.org', 'Team')):
            page = self.signed_in(email, name)
            old[name] = re.search(r'name="who" value="(\d+)"', page('/forum/account/')[2])[1]
        v = page   # the team's browser, with pages from when Anna, or nobody, was signed in there
        for who in (old['Anna'], ''):
            status, _, page, _ = v('/forum/ask/', title='Why does the import stay empty?', body='Words by Anna.', who=who)
            self.assertEqual(status, 409)
            self.assertIn('You are signed in as Team now', page)
            self.assertIn('Words by Anna.</textarea>', page)
            self.assertIn(f'name="who" value="{old["Team"]}"', page, 'it cannot be sent again')
        self.assertEqual(v('/forum/account/', first='Anna', was_first='Anna', was_mail='1', mail='1', who=old['Anna'])[0], 409)
        self.assertIn('value="Team"', v('/forum/account/')[2])
        _, at, _ = self.asked('ben@example.org')
        self.do(v, 'approve', at)
        status, _, page, _ = v('/forum/1/answer/', body='An answer by Anna.', who=old['Anna'])
        self.assertEqual(status, 409)
        self.assertIn('An answer by Anna.</textarea>', page)
        self.assertEqual(self.do(v, 'hide', at, who=old['Anna'])[0], 409)
        self.assertEqual(Visitor(self.site)(at)[0], 200)
        ben = self.signed_in('ben@example.org', 'Ben')
        status, _, page, _ = ben('/forum/edit/?post=1', body='Changed by the team.', title='x', seen='1', who=old['Team'])
        self.assertIn('Changed by the team.</textarea>', page)

    def test_sent_twice_is_one_post(self):
        ben, at, _ = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'approve', at)
        who = re.search(r'name="who" value="(\d+)"', team(at)[2])[1]
        before = len(self.mails('ben@example.org'))
        with concurrent.futures.ThreadPoolExecutor() as pool:
            pages = list(pool.map(lambda _: team('/forum/1/answer/', body='The same answer.', who=who), range(3)))
        self.assertEqual([p[0] for p in pages], [200] * 3)
        self.assertEqual(team(at)[2].count('The same answer.'), 1)
        self.assertEqual(len(self.mails('ben@example.org')), before + 1)
        for _ in range(2):
            ben('/forum/ask/', title='How do I export the coordinates?', body='As a table.')
        self.assertEqual(ben('/forum/')[2].count('How do I export the coordinates?'), 1)

    def test_a_solution_is_what_the_asker_read(self):
        ben, at, _ = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'approve', at)
        answer = self.post_id(team('/forum/1/answer/', body='Delete the folder.')[2])
        seen = self.seen(ben, at, answer)
        team(f'/forum/edit/?post={answer}', body='Retracted.', seen='1')
        page = ben('/forum/do/', what='solve', post=answer, seen=seen)[2]
        self.assertIn('changed in the meantime', page)
        self.assertIn('Retracted.', page)
        self.assertNotIn('Solution', page)
        self.assertIn('Solution', self.do(ben, 'solve', at)[2])

    def test_excerpts_keep_formulas(self):
        ben, at, _ = self.asked('ben@example.org', body='The *volume* `a*b` is Δ = 2*3*4 > 20 & #1.\n\n```\nx = a * b > c;\n```\n[here](https://a.org)')
        self.do(self.signed_in('team@example.org', 'Team'), 'approve', at)
        text = 'The volume a*b is Δ = 2*3*4 > 20 & #1. x = a * b > c; here'
        self.assertNotIn('volume', self.mails('team@example.org')[0])
        self.assertIn(html.escape(text), Visitor(self.site)('/forum/')[2])

    def test_an_account(self):
        ben, at, page = self.asked('ben@example.org')
        self.assertIn('<b>Anna</b>', page)
        full = {'first': 'Anna Lena', 'last': 'Öztürk', 'title': 'Dr.', 'degree': 'MD, PhD', 'position': 'Neurologist', 'institution': 'Charité – Universitätsmedizin Berlin', 'mail': '1'}
        for shown, name in (('full', 'Anna Lena Öztürk'), ('title', 'Dr. Anna Lena Öztürk'), ('initial', 'Anna Lena Ö.'), ('first', 'Anna Lena'), ('own', 'brainfan')):
            self.assertEqual(ben('/forum/account/', shown=shown, own='brainfan', **full)[1], '/forum/')
            self.assertIn(f'<b>{name}</b>', ben(at)[2])
        page = ben(at)[2]
        self.assertIn('MD, PhD, Neurologist, Charité – Universitätsmedizin Berlin', page)
        self.assertNotIn('Öztürk', page, 'the full name is shown beside another one')
        page = ben('/forum/account/')[2]
        for there in ('value="Öztürk"', 'value="brainfan"', '<option value="own" selected>', '<option value="Neurologist" selected>', '<option value="title">Title, first and last name</option>'):
            self.assertIn(there, page)
        # a page from before somebody changed the position and the emails: only what is changed there is changed
        old = {f'was_{k}': v for k, v in {**full, 'shown': 'own', 'own': 'brainfan'}.items()}
        ben('/forum/account/', **{**full, 'shown': 'own', 'own': 'brainfan', 'position': 'Neurosurgeon', 'mail': '0'})
        ben('/forum/account/', **{**full, **old, 'shown': 'first', 'own': 'brainfan'})
        page = ben('/forum/account/')[2]
        self.assertIn('<option value="Neurosurgeon" selected>', page)
        self.assertIn('<option value="first" selected>', page)
        self.assertNotIn(' checked', page, 'the emails are on again')
        # what is wrong comes back at its field, with everything else; what is no choice is none
        for wrong, field in (({'institution': 'see www.example.org'}, 'institution'), ({'shown': 'own', 'own': 'Lead-DBS team'}, 'own'), ({'first': '', 'last': ''}, 'first'), ({'first': 'x@example.org'}, 'first')):
            status, _, page, _ = ben('/forum/account/', **{**full, 'shown': 'full', **wrong})
            self.assertEqual(status, 400)
            self.assertIn(f'id="{field}-wrong"', page)
            self.assertIn('<option value="Neurologist" selected>', page)
        ben('/forum/account/', **{**full, 'position': '<b>King</b>', 'shown': 'x'})
        page = ben(at)[2]
        self.assertNotIn('King', page)
        self.assertIn('<b>Anna Lena Öztürk</b>', page)
        # a name is not put together from two pages
        ben('/forum/account/', **{**full, 'shown': 'first'})
        page = ben('/forum/account/', **{**full, 'last': 'Secret', 'shown': 'own', 'own': 'brainfan', **old})
        self.assertEqual(page[0], 409)
        self.assertIn('Your name was changed in the meantime', page[2])
        self.assertIn('value="Secret"', page[2])
        self.assertIn('<b>Anna Lena</b>', ben(at)[2])
        # two at the same moment change two things
        with contextlib.closing(sqlite3.connect(self.db, isolation_level=None)) as db, concurrent.futures.ThreadPoolExecutor() as pool:
            now = {**full, 'position': '', 'shown': 'full', 'own': '', 'mail': '1', 'who': re.search(r'name="who" value="(\d+)"', ben('/forum/account/')[2])[1]}
            was = {f'was_{k}': v for k, v in now.items() if k != 'who'}
            db.execute('BEGIN IMMEDIATE')
            both = [pool.submit(ben, '/forum/account/', **{**now, **was, **change}) for change in ({'mail': '0'}, {'institution': 'University of Oxford'})]
            time.sleep(.5)
            db.execute('COMMIT')
            self.assertEqual([b.result()[0] for b in both], [200, 200])
        page = ben('/forum/account/')[2]
        self.assertNotIn(' checked', page)
        self.assertIn('value="University of Oxford"', page)
        gone = Visitor(self.site)('/forum/account/', first='Anna', institution='Charité')
        self.assertEqual(gone[0], 403)
        self.assertIn('First name: Anna\nInstitution: Charité\nName on your posts: first and last name\nEmails about answers: no</textarea>', gone[2])
        opted_in = Visitor(self.site)('/forum/account/', first='Anna', was_review_mail='0', review_mail='1')
        self.assertIn('Emails about reviews: yes</textarea>', opted_in[2])
        # a name typed in one field when asking is taken apart
        cleo = self.asked('cleo@example.org', 'Another question altogether')[0]
        self.assertIn('name="first" required autocomplete="off" maxlength="60" value="Anna"', cleo('/forum/account/')[2])

    def test_what_cannot_be_noted_is_not_deleted(self):
        _, at, _ = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'approve', at)
        self.care()
        log = self.tmp / 'gone.log'
        log.chmod(0o400)
        self.assertEqual(self.do(team, 'delete', at, sure='1')[0], 503)
        self.assertEqual(Visitor(self.site)(at)[0], 200, 'it is gone, and would come back with a copy')
        log.chmod(0o600)
        self.assertEqual(self.do(team, 'delete', at, sure='1')[0], 200)
        copy, = self.tmp.glob('backup-*.sqlite')
        log.unlink()
        self.do(team, 'delete', self.asked('cleo@example.org', 'Another question altogether')[1], sure='1')
        with contextlib.closing(sqlite3.connect(copy)) as db:
            db.execute('UPDATE copy SET taken = taken - 5')
            db.commit()
        with self.assertRaises(subprocess.CalledProcessError) as error:
            self.care('restore', copy)
        self.assertIn(b'does not reach back', error.exception.stderr)
        self.care('restore', copy, 'anyway')

    def test_a_copy_does_not_bring_back_words_that_were_taken_out(self):
        ben, at, page = self.asked('ben@example.org', body='The scan of Erika Mustermann.')
        team, post = self.signed_in('team@example.org', 'Team'), self.post_id(page)
        self.do(team, 'approve', at)
        self.care()
        copy, = self.tmp.glob('backup-*.sqlite')
        team(f'/forum/edit/?post={post}', title='Why does the import stay empty?', body='The scan of a patient.', seen='1')
        ben('/forum/account/', first='B.', mail='1')
        last = 0
        for n in range(2):   # the same copy twice, and new posts after each
            self.assertIn(b'1 edited', self.care('restore', copy))
            self.assertEqual(Visitor(self.site)(at)[0], 404)
            _, new, page = self.asked(f'new{n}@example.org', 'The first one after that')
            self.assertGreater(int(self.post_id(page)), last, 'a number is given twice')
            last = int(self.post_id(page))
            old = self.tmp / 'old.json'
            old.write_text(json.dumps([{'old': k, 'title': f'Which coregistration for case {k}?', 'posts': [{'body': 'x', 'created': 1500000000, 'team': False, 'answer': False}]} for k in range(1100)]))
            self.bring(old)
            last += 1100
            self.db.unlink()   # and the database is lost
        self.care('restore', copy)
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute("SELECT name FROM people WHERE email = 'ben@example.org'").fetchone()[0], 'New member', 'a name that was taken away is back')
        self.assertIn('Erika', self.signed_in('team@example.org', 'Team')(at)[2])

    def test_a_copy_that_fails(self):
        Visitor(self.site)('/forum/')
        copy, = self.tmp.glob('backup-*.sqlite')
        copy.unlink()
        copy.mkdir()
        with self.assertRaises(subprocess.CalledProcessError):
            self.care()
        self.assertLess((self.tmp / 'cared').stat().st_mtime, time.time() - 3600, 'nobody tries again today')
        copy.rmdir()
        self.care()
        self.assertTrue(copy.is_file())

    def test_rejected_words_come_back(self):
        ben, at, page = self.asked('ben@example.org')
        team, post = self.signed_in('team@example.org', 'Team'), self.post_id(page)
        self.do(team, 'approve', at)
        answer = self.post_id(team('/forum/1/answer/', body='A first answer.')[2])
        before = self.seen(team, at, post)
        team(f'/forum/edit/?post={answer}', body='A corrected answer.', seen='1')
        self.assertIn('A corrected answer.', team('/forum/do/', what='delete', post=post, seen=before, sure='1')[2])
        self.do(team, 'hide', at, n=0)
        for who, path, form in ((ben, f'/forum/edit/?post={post}', {'title': 'A title he thought about', 'seen': '1'}), (team, '/forum/1/answer/', {}), (team, '/forum/edit/?post=999', {'seen': '1'})):
            status, _, page, _ = who(path, body='Words worth keeping.', **form)
            self.assertIn(status, (403, 404, 409))
            self.assertIn('Words worth keeping.</textarea>', page)
        self.assertIn('Words worth keeping.</textarea>', Visitor(self.site)('/forum/edit/?post=1', body='Words worth keeping.', seen='1')[2])

    def test_who_wants_no_emails_gets_none(self):
        ben, at, _ = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'approve', at)
        self.care()
        copy, = self.tmp.glob('backup-*.sqlite')
        time.sleep(1.1)
        self.assertIn('No more emails about this question.', ben('/forum/1/follow/', on='0')[2])
        ben('/forum/1/answer/', body='Thank you.')
        before = len(self.mails('ben@example.org'))
        team('/forum/1/answer/', body='You are welcome.')
        self.assertEqual(len(self.mails('ben@example.org')), before)
        team('/forum/1/follow/', on='1')
        team('/forum/1/follow/', on='0')
        with self.assertRaises(subprocess.CalledProcessError):
            self.care('restore', self.db)
        self.care('restore', copy)
        team = self.signed_in('team@example.org', 'Team')
        team('/forum/1/answer/', body='Again.')
        self.assertEqual(len(self.mails('ben@example.org')), before)
        before = len(self.mails('team@example.org'))
        ben = Visitor(self.site)
        ben('/forum/sign-in/', email='ben@example.org')
        ben('/forum/code/', code=self.code('ben@example.org'))
        ben('/forum/1/answer/', body='Thanks again.')
        self.assertEqual(len(self.mails('team@example.org')), before, 'a no from after the copy is forgotten')

    def test_a_database_of_the_version_before(self):
        Visitor(self.site)('/forum/')
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.executescript('CREATE TABLE drafts (id INTEGER); ALTER TABLE people DROP COLUMN profile; PRAGMA user_version=6;')
        self.assertEqual(self.asked()[0]('/forum/1/')[0], 200)
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.executescript("ALTER TABLE people DROP COLUMN profile; ALTER TABLE people ADD COLUMN about TEXT NOT NULL DEFAULT ''; PRAGMA user_version=7;")
        self.assertIn('No error at all', self.signed_in('team@example.org', 'Team')('/forum/1/')[2])
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.executescript('PRAGMA user_version=4;')
        self.assertEqual(Visitor(self.site)('/forum/')[0], 503)

    def test_a_copy_from_before_the_first_post(self):
        Visitor(self.site)('/forum/')
        copy, = self.tmp.glob('backup-*.sqlite')
        self.asked('ben@example.org')
        self.care('restore', copy)
        _, _, page = self.asked('cleo@example.org', 'The first one after that')
        self.assertGreater(int(self.post_id(page)), 1000, 'an old page fits a new post')

    def test_a_busy_forum_gives_the_words_back(self):
        ben, at, _ = self.asked('ben@example.org')
        with contextlib.closing(sqlite3.connect(self.db, isolation_level=None)) as db:
            db.execute('BEGIN IMMEDIATE')
            status, _, page, _ = ben('/forum/ask/', title='A question at a bad moment', body='These words took an hour.')
        self.assertEqual(status, 503)
        self.assertIn('These words took an hour.</textarea>', page)

    def test_sign_in_can_retry_the_same_code_after_a_busy_database(self):
        visitor, email = Visitor(self.site), 'anna@example.org'
        challenge = self.code_challenge(visitor('/forum/sign-in/', email=email)[2])
        code = self.code(email)
        with contextlib.closing(sqlite3.connect(self.db, isolation_level=None)) as db:
            db.execute('BEGIN IMMEDIATE')
            status, _, page, _ = visitor('/forum/code/', challenge=challenge, code=code)
            self.assertEqual(status, 503)
            self.assertEqual(self.code_challenge(page), challenge)
            self.assertEqual(db.execute('SELECT tries FROM codes').fetchone()[0], 0)
        self.assertEqual(visitor('/forum/code/', challenge=challenge, code=code)[1], '/forum/account/')
        self.assertEqual(len(self.mails(email)), 1)

    def test_signed_in_unread_is_shared_and_bound_to_the_visible_publication(self):
        team, at, _ = self.asked('team@example.org')
        account = 'reader@example.org'
        first = self.signed_in(account, 'Reader')
        second = self.signed_in(account, 'Reader')
        other = self.signed_in('other@example.org', 'Other')
        first('/forum/app/1/follow/', on='1')
        app = '/forum/app/'
        def unread(v):
            return 'data-unread' in re.search(r'<li class="app-row" data-question="1"[^>]*>', v(app)[2])[0]
        self.assertFalse(unread(first), 'no unread backlog on joining')
        team(at + 'answer/', body='First public reply.')
        self.assertTrue(unread(first))
        self.assertTrue(unread(second))
        self.assertTrue(unread(other))
        self.assertFalse(unread(Visitor(self.site)))
        self.assertIn('data-view="following" data-unread', second(app + '?view=mine')[2])
        def marker(v):
            return re.search(r'name="serial" value="(\d+)"', v(app + '1/')[2])[1]
        serial = marker(first)
        self.assertEqual(second(app + '1/read/', serial=serial, who='0', background='1')[0], 403)
        self.assertTrue(unread(first))
        self.assertEqual(first(app + '1/read/', serial=serial, background='1')[0], 204)
        self.assertFalse(unread(second))
        self.assertTrue(unread(other))
        self.assertNotIn('data-view="following" data-unread', second(app)[2])
        self.configure(review_all=True)
        other(at + 'answer/', body='An older reply still awaiting review.')
        self.assertFalse(unread(second))
        team(at + 'answer/', body='Another public reply.')
        latest = marker(second)
        first(app + '1/read/', serial=serial, background='1')
        self.assertTrue(unread(second))
        first(at + 'read/', serial=latest, background='1')
        self.assertFalse(unread(second))
        self.do(team, 'approve', at, n=2)
        self.assertTrue(unread(second), 'an earlier reply approved out of order must be marked new')
        self.do(team, 'hide', at, n=2)
        self.assertFalse(unread(first), 'a hidden reply must not keep an unread dot')
        self.care()
        with sqlite3.connect(next(self.tmp.glob('backup-*.sqlite'))) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM reads').fetchone()[0], 0)

    def test_private_review_feedback_and_resubmission(self):
        self.configure(review_all=True)
        anna, at, page = self.asked()
        team = self.signed_in('team@example.org', 'Team')
        other = self.signed_in('other@example.org', 'Other')
        post = self.post_id(page)
        app = '/forum/app/'
        updates = app + 'updates/'
        form = dict(post=post, what='revise', seen=self.seen(team, at, post))
        self.assertEqual(anna(app + 'do/', **form, reason='privacy')[0], 403)
        self.assertIn('Reason for the author', team(app + 'do/', **form)[2])
        self.assertEqual(team(app + 'do/', **form, reason='invented')[0], 400)
        self.assertIn('Request changes', team(at)[2])
        team(app + 'do/', **form, reason='privacy')
        self.assertNotIn('data-review=', team(app + '?view=held')[2])
        self.assertNotIn('value="approve"', team(at)[2])
        self.assertEqual(len(self.mails('anna@example.org')), 1, 'review email is opt-in')
        self.assertIn('Changes requested', anna(at)[2])
        self.assertIn('Remove identifying details', anna(updates)[2])
        self.assertIn('Edit and resubmit', anna(updates)[2])
        self.assertNotIn('Remove identifying details', other(updates)[2])
        self.assertIn('/sign-in/', Visitor(self.site)(updates)[1])
        self.assertIn('app-updates">1', anna(app)[2])
        other(updates, through='1')
        self.assertIn('app-updates">1', anna(app)[2])
        anna(updates, through='1')
        self.assertNotIn('app-updates">1', anna(app)[2])
        anna('/forum/account/', first='Anna', was_review_mail='0', review_mail='1')
        edit = app + 'edit/?post=' + post
        self.assertIn('Resubmit for review', anna(edit)[2])
        self.assertIn('Remove identifying details', anna(edit)[2])
        self.assertEqual(anna(edit, title='Updated public question', body='Revised wording.', seen='2')[0], 200)
        self.assertNotIn('Changes requested', anna(updates)[2])
        self.assertIn('data-review=', team(app + '?view=held')[2])
        self.assertEqual(other(at)[0], 404)
        self.do(team, 'approve', at)
        self.assertIn('Published', anna(updates)[2])
        self.assertEqual(other(at)[0], 200)
        notice = self.mails('anna@example.org')[-1]
        self.assertIn('/forum/updates/', notice)
        self.assertNotIn('Updated public question', notice)
        self.assertNotIn('Revised wording', notice)
        anna('/forum/account/', first='Anna', was_review_mail='1')
        anna(at + 'answer/', body='A reply for review.')
        self.do(team, 'reject', at, reason='off-topic')
        result = anna(updates)[2]
        self.assertIn('Declined', result)
        self.assertIn('outside the scope', result)
        self.assertNotIn('A reply for review.', result)
        self.assertNotIn('outside the scope', other(updates)[2])
        self.assertNotIn('A reply for review.', anna(at)[2])
        self.assertEqual(len(self.mails('anna@example.org')), 2)
        self.assertIn('A reply for review.', team(app + '?view=hidden')[2])

    def test_review_request_on_reply_leaves_queue_until_author_edits(self):
        self.configure(review_all=True)
        team, at, _ = self.asked('team@example.org')
        reader = self.signed_in('reader@example.org', 'Reader')
        page = reader(at + 'answer/', body='Need clarification.')[2]
        post = self.post_id(page)
        before = self.seen(team, at, post)
        self.do(team, 'revise', at, reason='clarify')
        self.assertIn('Changes requested on your reply', reader('/forum/app/')[2])
        self.assertNotIn('Your reply is in review', reader('/forum/app/')[2])
        self.assertNotIn('Yours, waiting for the team', reader('/forum/')[2])
        self.assertNotIn('data-review=', team('/forum/app/?view=held')[2])
        self.assertNotIn('Need clarification', Visitor(self.site)(at)[2])
        self.assertNotIn('Clarify the question', Visitor(self.site)(at)[2])
        self.assertEqual(reader('/forum/edit/?post=' + post, seen='1', body='From a stale tab.')[0], 409)
        self.assertIn('Clarify the question', reader('/forum/updates/')[2])
        self.assertEqual(reader('/forum/edit/?post=' + post, seen='2', body='More detail.')[0], 200)
        self.assertIn('Your reply is in review', reader('/forum/app/')[2])
        team('/forum/do/', post=post, what='approve', seen=before)
        self.assertNotIn('More detail.', Visitor(self.site)(at)[2])
        self.do(team, 'approve', at)
        self.assertIn('More detail.', Visitor(self.site)(at)[2])
        self.assertIn('Published', reader('/forum/updates/')[2])
        self.do(team, 'hide', at, n=0)
        self.assertNotIn('Why does the import', reader('/forum/updates/')[2])
        self.leave(reader)
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM feedback').fetchone()[0], 0)

    def test_upgrade_from_10_keeps_sessions_and_adds_member_updates(self):
        anna, at, _ = self.asked()
        with sqlite3.connect(self.db) as db:
            db.executescript('DROP TABLE publications; DROP TABLE feedback; DROP TABLE reads; DROP TABLE review_mail; PRAGMA user_version=10;')
        self.assertEqual(anna('/forum/app/updates/')[1], '/forum/app/updates/')
        self.assertEqual(anna(at)[0], 200)
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0], 11)

    def test_empty_app_has_real_manual_links_under_the_preview_prefix(self):
        self.doCleanups()
        self.setUp('/dev')
        status, _, page, _ = Visitor(self.site)('/dev/forum/app/')
        self.assertEqual(status, 200)
        self.assertIn('No questions here yet.', page)
        self.assertIn('From the manual', page)
        self.assertIn('href="/dev/manual/common-questions/#images"', page)
        self.assertNotIn('data-question=', page)

    def test_guest_follow_survives_resume_and_resend_without_auto_following(self):
        self.doCleanups()
        self.setUp('/dev')
        app = '/dev/forum/app/'
        team, guest = Visitor(self.site), Visitor(self.site)
        team(app + 'ask/', title='Where are my electrodes?', body='The reconstruction is empty.', name='Anna', email='team@example.org')
        team(app + 'code/', code=self.code('team@example.org'))
        topic, sign_in = app + '1/', app + 'sign-in/?next=follow-1'
        self.assertIn(f'href="{sign_in}" title="Sign in to follow"', guest(topic)[2])
        self.assertIn(f'action="{sign_in}"', guest(sign_in, email='invalid')[2])
        email = 'reader@example.org'
        self.assertIn(f'href="{sign_in}">Use another email', guest(sign_in, email=email)[2])
        self.assertIn(f'href="{app}code/"', guest(app + 'sign-in/')[2])
        self.assertEqual(guest(app + 'code/', again='1')[0], 200)
        status, at, page, _ = guest(app + 'code/', code=self.code(email))
        self.assertEqual((status, at), (200, topic))
        self.assertIn('class="app-follow" aria-pressed="false"', page)
        self.assertIn('Choose Follow', page)
        self.assertIn('class="app-follow" aria-pressed="true"', guest(topic + 'follow/', on='1')[2])

    def test_signing_in_to_report_returns_to_the_reply_without_reporting_it(self):
        team, at, _ = self.asked('team@example.org')
        team(at + 'answer/', body='Another reply.')
        for root, email in [('/forum/', 'a@example.org'), ('/forum/app/', 'b@example.org')]:
            guest = Visitor(self.site)
            sign_in = root + 'sign-in/?next=report-1-2'
            self.assertIn(f'href="{sign_in}">Sign in to report', guest(root + '1/')[2])
            self.assertIn(f'action="{sign_in}"', guest(sign_in)[2])
            guest(sign_in, email=email)
            status, url, page, _ = guest(root + 'code/', code=self.code(email))
            self.assertEqual((status, url), (200, root + '1/#p2'))
            self.assertIn('Report for review', page.split('id="p2"')[1])
        self.assertNotIn('Reported for review', team(at)[2])

    def test_personal_list_destination_belongs_to_the_current_sign_in(self):
        guest, app = Visitor(self.site), '/forum/app/'
        for view in ('mine', 'following'):
            sign_in = app + 'sign-in/?next=' + view
            self.assertIn(f'href="{sign_in}" data-view="{view}"', guest(app)[2])
            self.assertEqual(guest(app + '?view=' + view)[1], sign_in)
        old = self.code_challenge(guest(app + 'sign-in/?next=mine', email='first@example.org')[2])
        guest(app + 'sign-in/?next=following', email='second@example.org')
        self.assertEqual(guest(app + 'code/', challenge=old, code=self.code('first@example.org'))[0], 409)
        self.assertEqual(guest(app + 'code/', code=self.code('second@example.org'))[1], app + '?view=following')
        self.assertEqual(guest(app + 'sign-in/?next=mine')[1], app + '?view=mine')
        for target in ('//example.org', 'follow-1/extra', 'report-1-2%0A', 'admin'):
            self.assertEqual(guest(app + 'sign-in/?next=' + target)[1], app + 'account/')

    def test_app_guest_destination_never_displaces_a_kept_draft(self):
        guest, app = Visitor(self.site), '/forum/app/'
        guest(app + 'ask/', title='Where are my electrodes?', body='An unsent question.', name='Anna', email='first@example.org')
        guest(app + 'sign-in/?next=mine', email='another@example.org')
        status, at, page, _ = guest(app + 'code/', code=self.code('another@example.org'))
        self.assertEqual((status, at), (200, app + 'draft/'))
        self.assertIn('An unsent question.</textarea>', page)
        self.assertIn('has not been sent yet', page)

    def test_app_filters_and_search_share_public_questions(self):
        team = self.signed_in('team@example.org', 'Team')
        team('/forum/ask/', title='Where are my electrodes?', body='The reconstruction is empty.')
        team('/forum/1/answer/', body='Check the reconstruction folder.')
        self.do(team, 'solve', '/forum/1/')
        team('/forum/ask/', title='How do I import images?', body='My DICOM folder is empty.')
        guest = Visitor(self.site)
        self.assertIn('href="/forum/app/"', guest('/forum/')[2])
        self.assertIn('href="/forum/app/1/"', guest('/forum/1/')[2])
        self.assertNotIn('Moderation queue', guest('/forum/app/')[2])
        self.assertIn('Moderation queue', team('/forum/app/')[2])
        self.assertIn('My DICOM folder is empty.', guest('/forum/app/2/')[2])
        for show, present, absent in [('open', 'import images', 'my electrodes'), ('solved', 'my electrodes', 'import images')]:
            page = guest('/forum/app/?show=' + show)[2]
            self.assertIn(present, page)
            self.assertNotIn(absent, page)
        status, at, page, _ = guest('/forum/app/', q='reconstruction')
        self.assertEqual((status, at), (200, '/forum/app/'))
        self.assertIn('my electrodes', page)
        self.assertNotIn('import images', page)
        self.assertNotIn('?q=reconstruction', page)
        self.assertNotIn('my electrodes', guest('/forum/app/?show=open', q='reconstruction')[2])
        self.assertNotIn('import images', guest('/forum/app/?show=solved', q='DICOM')[2])

    def test_app_categories_scope_rows_search_and_status_filters(self):
        team, guest = self.signed_in('team@example.org', 'Team'), Visitor(self.site)
        app = '/forum/app/'
        categories = ('imaging', 'visualization', 'start', 'group', 'stimulation', 'reconstruction')
        for category in categories:
            self.assertEqual(team(app + 'ask/', category=category, title='How do I check ' + category + '?', body='Template alignment.')[0], 200)
        for number, category in enumerate(categories, 1):
            view = app + '?view=' + category
            for form in ({}, {'q': 'alignment'}):
                with self.subTest(category=category, search=bool(form)):
                    status, url, page, _ = guest(view, **form)
                    self.assertEqual((status, url), (200, view))
                    self.assertEqual(re.findall(r'data-question="(\d+)"', page), [str(number)])
                    self.assertIn(f'href="{app}{number}/?view={category}"', page)
                    self.assertIn('hx-target="#app-panel"', page)
                    self.assertNotIn('id="app-feed"', page)
                    self.assertNotIn('app-pictures', page)

        view = app + '?view=imaging&show='
        self.assertIn('data-question="1"', guest(view + 'unanswered')[2])
        team('/forum/1/answer/', body='Check the alignment first.')
        self.assertNotIn('data-question=', guest(view + 'unanswered', q='alignment')[2])
        self.assertIn('data-question="1"', guest(view + 'open')[2])
        self.do(team, 'solve', '/forum/1/')
        self.assertNotIn('data-question=', guest(view + 'open')[2])
        self.assertIn('data-question="1"', guest(view + 'solved', q='alignment')[2])
        thread = guest(app + '1/?view=imaging&show=solved')[2]
        self.assertIn('id="app-feed"', thread)
        self.assertIn('id="app-title"', thread)

    def test_app_illustrations_and_category_survive_sign_in_and_review(self):
        app = '/forum/app/'
        anna, guest = Visitor(self.site), Visitor(self.site)
        ask = anna(app + 'ask/')[2]
        self.assertIn('name="category"', ask)
        self.assertIn('name="illustrations"', ask)
        self.assertNotIn('type="file"', ask)
        form = dict(name='Anna', email='anna@example.org', title='Where is the template?', body='Which atlas?', illustrations='1')
        self.assertEqual(anna(app + 'ask/', category='unknown', **form)[0], 400)
        self.assertFalse(self.mails())
        self.assertEqual(anna(app + 'ask/', category='imaging', **form)[1].split('?')[0], app + 'code/')
        self.assertEqual(anna(app + 'code/', code=self.code(form['email']))[1], app + '1/')
        self.assertNotIn('data-question=', guest(app + '?view=imaging')[2])
        self.do(self.signed_in('team@example.org', 'Team'), 'approve', '/forum/1/')
        page = guest(app + '?view=imaging')[2]
        self.assertIn('data-question="1"', page)
        pictures = re.search(r'<(\w+)\b[^>]*class="[^"]*\bapp-pictures\b[^"]*"[^>]*>(.*?)</\1>', page, re.S)
        self.assertIsNotNone(pictures)
        images = re.findall(r'<img\b[^>]*\bsrc="([^"]+)"', pictures[2])
        self.assertEqual(len(images), 2)
        self.assertNotEqual(images[0], images[1])
        self.assertTrue(all(src.startswith('/') and not src.startswith('//') for src in images))

    def test_app_personal_lists_and_staff_queues_are_scoped_to_the_viewer(self):
        anna, at, _ = self.asked(title='Where is the private draft?')
        ben, team = self.signed_in('ben@example.org', 'Ben'), self.signed_in('team@example.org', 'Team')
        guest, app = Visitor(self.site), '/forum/app/'
        team('/forum/ask/', title='Where is the public atlas?', body='Question to follow.')
        for view in ('mine', 'following'):
            self.assertEqual(guest(app + '?view=' + view)[1].split('?')[0], app + 'sign-in/')
            self.assertNotIn('data-question=', ben(app + '?view=' + view)[2])
        self.assertIn('data-question="1"', anna(app + '?view=mine')[2])
        ben(app + '2/follow/', on='1')
        self.assertIn('data-question="2"', ben(app + '?view=following', q='atlas')[2])
        self.assertNotIn('data-question="2"', ben(app + '?view=mine')[2])
        ben(app + '2/follow/', on='0')
        self.assertNotIn('data-question="2"', ben(app + '?view=following')[2])
        for view in ('held', 'reports', 'hidden'):
            if view == 'reports':
                self.do(team, 'approve', at)
                self.do(anna, 'report', at)
            if view == 'hidden':
                self.do(team, 'hide', at)
            queue = '?view=' + view
            self.assertIn('data-question="1"', team(app + queue)[2])
            self.assertIn('private draft', team(app + '1/' + queue)[2])
            for reader in (guest, ben):
                if view != 'reports':
                    self.assertNotIn('data-question="1"', reader(app, q='private')[2])
                    self.assertEqual(reader(app + '1/')[0], 404)
                else:
                    self.assertNotIn('Reported for review', reader(app + '1/')[2])
                for path, form in ((app + queue, {}), (app + queue, {'q': 'private'}), (app + '1/' + queue, {})):
                    status, _, page, _ = reader(path, **form)
                    self.assertEqual(status, 403, path)
                    self.assertNotIn('private draft', page)

    def staff_accounts(self):
        self.configure(team=['admin@example.org', 'team@example.org'], admins=['admin@example.org'])
        return self.signed_in('admin@example.org', 'Ruth'), self.signed_in('team@example.org', 'Sam')

    def access_form(self, admin, person, what):
        forms = re.findall(r'<form\b.*?</form>', admin('/forum/app/admin/access/')[2], re.S)
        target, = [form for form in forms if f'name="person" value="{person}"' in form and f'value="{what}"' in form]
        version = re.search(r'name="version" value="([^"]+)"', target)[1]
        return dict(what=what, person=person, version=html.unescape(version))

    def test_app_administration_requires_an_enrolled_admin(self):
        admin, team = self.staff_accounts()
        self.configure(admins=['admin@example.org', 'anna@example.org'])
        anna = self.signed_in('anna@example.org', 'Anna')  # designated but not on the team
        app, root = '/forum/app/', '/forum/app/admin/'
        self.assertIn('Administration', admin(app)[2])
        self.assertIn('view=held', team(app)[2])
        self.assertEqual(anna(app + '?view=held')[0], 403)
        for section in ('', 'access/', 'audit/', 'backups/'):
            self.assertEqual(admin(root + section)[0], 200, section)
        for reader in (Visitor(self.site), anna, team):
            page = reader(app)[2]
            self.assertNotIn('Administration', page)
            self.assertNotIn(root, page)
            for section in ('', 'access/', 'audit/', 'backups/'):
                for form in ({}, dict(what='backup', sure='1')):
                    self.assertEqual(reader(root + section, **form)[0], 403, section)

    def test_admin_queue_prioritizes_pending_work_and_links_to_review(self):
        admin, team = self.staff_accounts()
        root = '/forum/app/admin/'
        empty = admin(root)[2]
        self.assertIn('Review queue is clear', empty)
        self.assertIn('Delivery unverified', empty)
        self.assertNotIn('Checks passed', empty)
        self.asked()
        page = admin(root)[2]
        self.assertIn('1 post needs review', page)
        self.assertIn('Oldest item added', page)
        self.assertIn('href="/forum/app/?view=held">Review posts', page)
        self.assertNotIn('anna@example.org', page)
        self.assertNotIn('Why does the import stay empty?', page)
        self.assertIn('No verified restore', admin(root + 'backups/')[2])
        self.care()
        self.assertIn('Restore verified', admin(root + 'backups/')[2])
        self.assertNotIn('Restore verified', team(root + 'backups/')[2])
        health = json.loads(self.care('check'))
        self.assertEqual((health['admins'], health['on_alerts'], health['awaiting_pairing']), (1, 2, 0))
        self.assertNotIn('example.org', json.dumps(health))

    def test_admin_events_keep_sign_in_times_and_filter_before_the_limit(self):
        admin, team = self.staff_accounts()
        root = '/forum/app/admin/audit/'
        with contextlib.closing(sqlite3.connect(self.db)) as db, db:
            actor = db.execute("SELECT id FROM people WHERE email='team@example.org'").fetchone()[0]
            db.execute('DELETE FROM audit')
            db.execute("INSERT INTO audit VALUES (unixepoch(), ?, 'backup', 0)", (actor,))
            db.execute("INSERT INTO audit VALUES (unixepoch(), ?, 'approve', 17)", (actor,))
            db.executemany("INSERT INTO audit VALUES (unixepoch(), ?, 'sign-in', ?)", [(actor, actor)] * 5)
        page = admin(root)[2]
        self.assertIn('Signed in 5 times', page)
        self.assertEqual(page.split('class="admin-times">')[1].split('</div>')[0].count('<time '), 5)
        self.assertNotIn('team@example.org', page)
        self.assertNotIn('Signed in', admin(root + '?filter=moderation')[2])
        self.assertIn('Published post #17', admin(root + '?filter=moderation')[2])
        self.assertNotIn('Published post', admin(root + '?filter=access')[2])
        self.assertEqual(admin(root + '?filter[]=backups')[0], 400)
        self.assertEqual(team(root + '?filter=access')[0], 403)
        with contextlib.closing(sqlite3.connect(self.db)) as db, db:
            db.executemany("INSERT INTO audit VALUES (unixepoch(), ?, 'sign-in', ?)", [(actor, actor)] * 50)
        self.assertIn('Created a backup', admin(root + '?filter=backups')[2])

    def test_admin_pause_and_resume_require_confirmation_and_revoke_sessions(self):
        admin, team = self.staff_accounts()
        second = self.signed_in('team@example.org', 'Sam')
        access, queue = '/forum/app/admin/access/', '/forum/app/?view=held'
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            people = dict(db.execute('SELECT email, id FROM people'))
        actor, person = people['admin@example.org'], people['team@example.org']
        pause = self.access_form(admin, person, 'pause')
        self.assertEqual(team(access, **pause, sure='1')[0], 403)
        self.assertIn('name="sure" value="1"', admin(access, **pause)[2])
        self.assertEqual(team(queue)[0], 200)
        self.assertEqual(admin(access, **pause, sure='1')[0], 200)
        for session in (team, second):
            self.assertEqual(session('/forum/account/')[1], '/forum/sign-in/')
        events = json.loads(self.care('audit'))
        self.assertEqual([(e['actor'], e['target']) for e in events if e['action'] == 'pause'], [(actor, person)])
        member = self.signed_in('team@example.org', 'Sam')
        self.assertEqual(member('/forum/account/')[1], '/forum/account/')
        self.assertEqual(member(queue)[0], 403)
        resume = self.access_form(admin, person, 'resume')
        self.assertIn('name="sure" value="1"', admin(access, **resume)[2])
        self.assertEqual(member(queue)[0], 403)
        self.assertEqual(admin(access, **resume, sure='1')[0], 200)
        self.assertEqual(member('/forum/account/')[1], '/forum/sign-in/')
        restored = self.signed_in('team@example.org', 'Sam')
        self.assertIn(admin(access, **pause, sure='1')[0], (400, 403, 409), 'a stale form paused the moderator again')
        self.assertEqual(restored(queue)[0], 200)

    def test_admin_role_changes_end_sessions_and_protect_other_admins(self):
        admin, team = self.staff_accounts()
        root = '/forum/app/admin/'
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            people = dict(db.execute('SELECT email, id FROM people'))
        self.configure(admins=['admin@example.org', 'team@example.org'])
        self.assertEqual(team('/forum/account/')[1], '/forum/sign-in/')
        promoted = self.signed_in('team@example.org', 'Sam')
        for person in people.values():
            # Use the current version for that person. A stale token would mask a missing role check.
            form = self.access_form(admin, person, 'mute')
            form['what'] = 'pause'
            self.assertIn(admin(root + 'access/', **form, sure='1')[0], (400, 403, 409))
        self.assertEqual(admin(root)[0], 200)
        self.assertEqual(promoted(root)[0], 200)
        self.configure(admins=['admin@example.org'])
        self.assertEqual(promoted('/forum/account/')[1], '/forum/sign-in/')
        self.assertEqual(promoted(root)[0], 403)

    def test_moderators_cannot_block_admins_from_either_forum_view(self):
        admin, team = self.staff_accounts()
        admin('/forum/ask/', title='Where are the examples?', body='Looking for a tutorial.')
        for base in ('/forum/', '/forum/app/'):
            at = base + '1/'
            page = team(at)[2]
            self.assertNotIn('value="block"', page)
            post = self.post_id(page)
            self.assertEqual(team(base + 'do/', what='block', post=post, seen=self.seen(team, at, post), sure='1')[0], 403)
        self.assertEqual(admin('/forum/app/admin/')[0], 200)
        self.assertEqual(Visitor(self.site)('/forum/1/')[0], 200)

    def test_admin_backup_requires_recent_sign_in_and_stays_private(self):
        admin, team = self.staff_accounts()
        backups = '/forum/app/admin/backups/'
        for copy in self.tmp.glob('backup-*.sqlite'):
            copy.unlink()  # discard the automatic startup copy in this fixture
        with contextlib.closing(sqlite3.connect(self.db)) as db, db:
            person = db.execute("SELECT id FROM people WHERE email='team@example.org'").fetchone()[0]
        pause = self.access_form(admin, person, 'pause')
        with contextlib.closing(sqlite3.connect(self.db)) as db, db:
            db.execute('UPDATE sessions SET started=started-601')
        self.assertIn('Read only', admin(backups)[2])
        self.assertNotIn('Create backup', admin(backups)[2])
        self.assertNotIn('value="pause"', admin('/forum/app/admin/access/')[2])
        self.assertEqual(admin('/forum/app/admin/access/', **pause, sure='1')[0], 403)
        self.assertEqual(team('/forum/app/?view=held')[0], 200)
        self.assertEqual(admin(backups, what='backup', sure='1')[0], 403)
        self.assertEqual(list(self.tmp.glob('backup-*.sqlite')), [])
        fresh = self.signed_in('admin@example.org', 'Ruth')
        status, _, page, _ = fresh(backups, what='backup', sure='1')
        self.assertEqual(status, 200)
        copy, = self.tmp.glob('backup-*.sqlite')
        with contextlib.closing(sqlite3.connect(copy)) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM people').fetchone()[0], 2)
            self.assertEqual(db.execute('SELECT count(*) FROM sessions').fetchone()[0], 0)
        self.assertNotIn(str(self.tmp), page)
        self.assertNotRegex(page, r'href="[^"]*\.sqlite')
        for reader in (Visitor(self.site), team, fresh):
            self.assertIn(reader(backups + copy.name)[0], (403, 404))

    def test_admin_preserves_alert_coverage_and_can_end_staff_sessions(self):
        admin, team = self.staff_accounts()
        access = '/forum/app/admin/access/'
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            people = dict(db.execute('SELECT email, id FROM people'))
        actor, person = people['admin@example.org'], people['team@example.org']
        pause = self.access_form(admin, person, 'pause')
        mute = self.access_form(admin, actor, 'mute')
        self.assertEqual(admin(access, **mute, sure='1')[0], 200)
        self.assertEqual(admin(access, **pause, sure='1')[0], 403)
        self.assertNotIn('value="mute"', admin(access)[2])
        on = self.access_form(admin, actor, 'notify')
        self.assertEqual(admin(access, **on, sure='1')[0], 200)
        out = self.access_form(admin, person, 'signout')
        self.assertEqual(admin(access, **out, sure='1')[0], 200)
        self.assertEqual(team('/forum/account/')[1], '/forum/sign-in/')
        self.assertEqual(admin(access, **out, sure='1')[0], 409)

    def test_admin_sign_in_handoff_totals_are_private_and_best_effort(self):
        admin, _ = self.staff_accounts()
        stats = self.tmp / 'mail-stats.json'
        self.assertEqual(stats.stat().st_mode & 0o077, 0)
        rows = json.loads(stats.read_text()).values()
        self.assertEqual(sum(r['sent'] for r in rows), 2)
        for row in rows:
            self.assertEqual(set(row), {'sent', 'failed', 'slow', 'max_ms', 'last'})
        stats.unlink()
        stats.mkdir()  # a failed metric write must not break sign-in
        self.assertEqual(self.signed_in('reader@example.org', 'Reader')('/forum/account/')[0], 200)
        self.assertEqual(admin('/forum/app/admin/')[0], 200)

    def test_app_block_confirmation_and_moderated_return_to_public_view(self):
        anna, at, _ = self.asked()
        team = self.signed_in('team@example.org', 'Team')
        guest, app = Visitor(self.site), '/forum/app/'
        question = app + '1/?view=held'
        block = dict(post='1', what='block', queue='held', seen=self.seen(team, question, '1'))
        confirm = team(app + 'do/', **block)[2]
        self.assertIn('Block Anna?', confirm)
        self.assertIn('name="queue" value="held"', confirm)
        self.assertIn('name="sure" value="1"', confirm)
        self.assertEqual(anna(at)[0], 200)
        self.assertEqual(team(app + 'do/', **block, sure='1')[1], app + '?view=held')
        self.assertEqual(anna(at)[0], 404)
        hidden = team(app + '?view=hidden')[2]
        self.assertIn('Blocked members', hidden)
        self.assertNotIn('anna@example.org', hidden)
        person = re.search(r'name="person" value="(\d+)"', hidden)[1]
        self.assertEqual(team(app + 'unblock/', person=person)[1], app + '?view=hidden')
        self.assertEqual(guest(at)[0], 404)
        seen = self.seen(team, app + '1/?view=hidden', '1')
        status, url, page, _ = team(app + 'do/', what='approve', post='1', seen=seen, queue='hidden')
        self.assertEqual((status, url), (200, app + '?view=hidden'))
        self.assertNotIn('data-review="1"', page)
        self.assertEqual(guest(at)[0], 200)

    def test_app_shares_sessions_and_respects_review_on_refresh(self):
        self.configure(review_all=True)
        anna, team = self.signed_in('anna@example.org', 'Anna'), self.signed_in('team@example.org', 'Team')
        guest = Visitor(self.site)
        path = '/forum/app/1/'
        status, at, page, _ = anna('/forum/app/ask/', title='Which atlas should I use?', body='An unpublished question.')
        self.assertEqual((status, at), (200, path))
        self.assertIn('An unpublished question.', page)
        self.assertEqual(guest(path)[0], 404)
        self.assertNotIn('Which atlas', guest('/forum/app/')[2])
        self.do(team, 'approve', '/forum/1/')
        self.assertEqual(anna(path + 'follow/', on='0')[1], path)
        self.assertIn('name="on" value="1"', anna('/forum/1/')[2])
        ben = self.signed_in('ben@example.org', 'Benedict')
        status, at, page, _ = ben(path + 'answer/', body='A reply awaiting review.')
        self.assertEqual((status, at.split('#')[0]), (200, path))
        self.assertIn('A reply awaiting review.', page)
        for reader in (guest, anna):
            self.assertNotIn('A reply awaiting review.', reader(path)[2])
            self.assertNotIn('Benedict', reader('/forum/app/')[2])
            self.assertNotIn('data-question=', reader('/forum/app/', q='awaiting')[2])

        def refresh(visitor):
            request = urllib.request.Request(self.site + path + '?refresh=1', headers={'HX-Request': 'true'})
            with visitor.open(request, timeout=20) as response:
                self.assertIn('no-store', response.headers['Cache-Control'])
                self.assertEqual(response.headers.get('X-Forum-Waiting'), '1' if visitor is team else None)
                return response.read().decode()

        self.assertNotIn('A reply awaiting review.', refresh(guest))
        self.assertNotIn('A reply awaiting review.', refresh(anna))
        self.assertIn('A reply awaiting review.', refresh(ben))
        seen = int(time.time()) - 90
        with contextlib.closing(sqlite3.connect(self.db)) as db, db:
            db.execute('UPDATE sessions SET seen=?', (seen,))
        self.assertIn('A reply awaiting review.', refresh(team))
        with contextlib.closing(sqlite3.connect(self.db)) as db, db:
            self.assertEqual(db.execute('SELECT max(seen) FROM sessions').fetchone()[0], seen, 'polling must not extend a session')
        self.do(team, 'approve', '/forum/1/')
        self.assertIn('Benedict', guest('/forum/app/')[2])
        feed = refresh(guest)
        self.assertIn('A reply awaiting review.', feed)
        self.assertNotIn('<textarea', feed)
        self.assertNotIn('anna@example.org', feed)
        self.do(team, 'hide', '/forum/1/')
        self.assertNotIn('Benedict', guest('/forum/app/')[2])
        self.assertNotIn('A reply awaiting review.', refresh(anna))

    def test_app_preview_sign_in_and_assets(self):
        self.doCleanups()
        self.setUp('/dev')
        v = Visitor(self.site)
        app = '/dev/forum/app/'
        page = v(app)[2]
        self.assertIn('noindex', page)
        self.assertIn('/dev/forum-assets/forum.webmanifest', page)
        self.assertNotIn('site.webmanifest', page)
        self.assertIn('/dev/forum-assets/htmx-2.0.11.min.js', page)
        self.assertIn('action="/dev/forum/app/sign-in/"', v(app + 'sign-in/')[2])
        other = Visitor(self.site, 'https://other.example')
        self.assertEqual(other(app + 'sign-in/', email='anna@example.org')[0], 403)
        self.assertFalse(self.mails())
        self.assertEqual(v(app + 'sign-in/', email='anna@example.org')[1].split('?')[0], app + 'code/')
        self.assertEqual(v(app + 'code/', code=self.code('anna@example.org'))[1], app + 'account/')
        self.assertEqual(v('/dev/forum/account/')[1], '/dev/forum/account/')
        self.assertEqual({cookie.path for cookie in v.jar}, {'/dev/forum/'})

    def test_preview_uses_the_configured_host_before_showing_forms(self):
        self.doCleanups()
        self.setUp('/dev')
        origin = 'https://www.lead-dbs.org'
        self.configure(site=origin + '/dev/', demo=False)
        # Both preview hostnames reach the same PHP server. Inspect redirects without leaving loopback.
        with contextlib.closing(http.client.HTTPConnection(urllib.parse.urlsplit(self.site).netloc, timeout=10)) as client:
            path = '/dev/forum/sign-in/'
            for method, url in [('GET', path), ('HEAD', '/dev/forum/ask/?title=How%20to%20import%3F')]:
                client.request(method, url, headers={'Host': 'lead-dbs.org'})
                with client.getresponse() as r:
                    self.assertEqual((r.status, r.getheader('Location')), (302, origin + url))
            client.request('GET', path, headers={'Host': 'www.lead-dbs.org'})
            with client.getresponse() as r:
                self.assertEqual(r.status, 200)
                self.assertIn('action="/dev/forum/sign-in/"', r.read().decode())
            # Never forward a submitted form or accept the other origin, even on the canonical host.
            headers = {'Host': 'www.lead-dbs.org', 'Origin': origin, 'Content-Type': 'application/x-www-form-urlencoded'}
            for host in ('lead-dbs.org', 'www.lead-dbs.org'):
                wrong = {**headers, 'Host': host, 'Origin': 'https://lead-dbs.org'}
                client.request('POST', path, 'email=anna%40example.org', wrong)
                with client.getresponse() as r:
                    self.assertEqual(r.status, 403)
            self.assertEqual(self.mails(), [])

            client.request('POST', path, 'email=anna%40example.org', headers)
            with client.getresponse() as r:
                self.assertEqual((r.status, r.getheader('Location')), (303, '/dev/forum/code/'))
                headers['Cookie'] = r.getheader('Set-Cookie').split(';', 1)[0]
            self.assertEqual(len(self.mails('anna@example.org')), 1)
            client.request('GET', '/dev/forum/code/', headers=headers)
            with client.getresponse() as r:
                challenge = self.code_challenge(r.read().decode())
            client.request('POST', '/dev/forum/code/', 'code=' + self.code('anna@example.org') + '&challenge=' + challenge, headers)
            with client.getresponse() as r:
                self.assertEqual((r.status, r.getheader('Location')), (303, '/dev/forum/account/'))

    def test_in_a_folder_of_the_site(self):
        self.doCleanups()
        self.setUp('/dev')
        anna = Visitor(self.site)
        page = anna('/dev/forum/ask/')[2]
        self.assertIn('action="/dev/forum/ask/"', page)
        self.assertNotRegex(page, r'(href|action)="/(?!dev/)')
        status, at, page, _ = anna('/dev/forum/ask/', title='Why does the import stay empty?', body='See [this](https://a.org/ href="/x").', name='Anna', email='anna@example.org')
        self.assertEqual((status, at.split('?')[0]), (200, '/dev/forum/code/'), page)
        self.assertEqual({c.path for c in anna.jar}, {'/dev/forum/'})
        status, at, page, _ = anna('/dev/forum/code/', code=self.code('anna@example.org'))
        self.assertEqual((status, at.split('#')[0]), (200, '/dev/forum/1/'))
        self.assertIn(self.site + '/dev/forum/1/', self.mails('team@example.org')[0])
        self.assertEqual(json.loads(anna('/dev/forum/similar', q='images import')[2])[0]['url'], '/dev/manual/common-questions/#images')

    def test_the_old_forum(self):
        old = self.tmp / 'old.json'
        topic = {'old': 77, 'title': 'Which MNI space do the atlases use?', 'posts': [
            {'body': 'I found two templates.', 'created': 1520000000, 'team': False, 'answer': False},
            {'body': 'The 2009b nonlinear asymmetric one.', 'created': 1520100000, 'team': True, 'answer': True}]}
        for title in (topic['title'], 'Which MNI space do the atlases need?'):
            old.write_text(json.dumps([{**topic, 'title': title}]))
            self.bring(old)
        old.write_text(json.dumps([{**topic, 'old': 78}, {**topic, 'old': 79, 'title': 'short'}]))
        with self.assertRaises(subprocess.CalledProcessError):
            self.bring(old)
        anna, at, _ = self.asked()
        page = anna('/forum/')[2]
        self.assertIn('Old forum, 2018', page)
        self.assertNotIn('the atlases need', page)
        self.assertEqual(page.count('Old forum, 2018'), 1, 'a question came in twice, or half a file did')
        page = anna('/forum/1/')[2]
        for words in ('Lead-DBS team', 'Solution', 'From the old forum'):
            self.assertIn(words, page)
        self.assertNotIn('<textarea', page)
        self.assertEqual(anna('/forum/1/answer/', body='Me too')[0], 403)
        self.assertNotIn('MNI space', anna('/forum/?show=open')[2])
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'delete', '/forum/1/', n=0, sure='1')
        old.write_text(json.dumps([topic]))
        self.bring(old)
        self.assertNotIn('MNI space', anna('/forum/')[2], 'a deleted question comes back')

    def test_a_copy_every_day(self):
        self.asked()
        copies = list(self.tmp.glob('backup-*.sqlite'))
        self.assertEqual(len(copies), 1)
        self.assertEqual(copies[0].stat().st_mode & 0o077, 0)
        with sqlite3.connect(copies[0]) as db:
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')

    def test_without_a_right_configuration_it_stays_closed(self):
        config = self.tmp / 'config.json'
        good = json.loads(config.read_text())
        for change in ({'key': 'short'}, {'database': str(self.tmp / 'web/forum.sqlite')}, {'demo': True, 'site': 'https://www.lead-dbs.org'}):
            config.write_text(json.dumps({**good, **change}))
            self.assertEqual(Visitor(self.site)('/forum/')[0], 503, change)


if __name__ == '__main__':
    unittest.main()
