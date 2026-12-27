"""The site's own forum (server/forum/) on a loopback PHP server, as a visitor and as the team use it. Mail goes into a temporary
folder, never to a real address."""
import contextlib
import html
import http.cookiejar
import json
import os
from pathlib import Path
import re
import shutil
import socket
import sqlite3
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request

from prerequisites import needs

ROOT = Path(__file__).resolve().parents[1]
SHELL = ('<!doctype html><html><head><title>Forum</title><meta name=robots content="noindex"><meta property="og:title" content="x">'
         '<script>var a = 1</script></head><body><main><div data-forum></div></main></body></html>')


class Visitor:
    def __init__(self, site, origin=None):
        self.site, self.origin = site, origin or site
        self.jar = http.cookiejar.CookieJar()
        self.open = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar)).open

    def __call__(self, path, **form):
        """(status, address, page, headers)"""
        data = urllib.parse.urlencode(form).encode() if form else None
        request = urllib.request.Request(self.site + path, data, {'Origin': self.origin} if form else {})
        try:
            r = self.open(request, timeout=20)
        except urllib.error.HTTPError as error:
            r = error
        return r.status, r.url.replace(self.site, ''), r.read().decode(), r.headers


@needs(shutil.which('php'), 'PHP CLI')
class ForumTests(unittest.TestCase):
    def setUp(self, base=''):
        self.tmp = Path(tempfile.mkdtemp(prefix='lead-forum-')).resolve()
        self.addCleanup(shutil.rmtree, self.tmp)
        web, here = self.tmp / 'web', self.tmp / ('web' + base)
        (here / 'forum-shell').mkdir(parents=True)
        (here / 'forum-shell/index.html').write_text(SHELL)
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
                                      'delivery': 'outbox', 'outbox': str(self.tmp / 'outbox')}))
        (self.tmp / 'router.php').write_text(f"<?php require $_SERVER['DOCUMENT_ROOT'] . '{base}/forum/index.php';")
        log = (self.tmp / 'php.log').open('w')
        server = subprocess.Popen(['php', '-S', f'127.0.0.1:{port}', '-t', str(web), str(self.tmp / 'router.php')], stdout=log, stderr=log,
                                  env=dict(os.environ, LEAD_FORUM_CONFIG=str(config)))
        self.addCleanup(log.close)
        self.addCleanup(server.wait)
        self.addCleanup(server.terminate)
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', port), 1).close()
                break
            except OSError:
                time.sleep(.05)

    def mails(self, to=None):
        out = [p.read_text() for p in sorted((self.tmp / 'outbox').iterdir())]
        return [m for m in out if to is None or m.startswith(f'To: {to}\n')]

    def code(self, to):
        return re.search(r'Your code: (\d{6})', self.mails(to)[-1])[1]

    def signed_in(self, email, name):
        v = Visitor(self.site)
        v('/forum/sign-in/', email=email)
        self.assertEqual(v('/forum/code/', code=self.code(email))[0], 200)
        v('/forum/account/', name=name, mail='1')
        return v

    def asked(self, email='anna@example.org', title='Why does the import stay empty?', body='No error at all.'):
        v = Visitor(self.site)
        status, at, page, _ = v('/forum/ask/', title=title, body=body, name='Anna', email=email)
        self.assertEqual((status, at), (200, '/forum/code/'), page)
        status, at, page, _ = v('/forum/code/', code=self.code(email))
        self.assertEqual(status, 200)
        return v, at.split('#')[0], page

    def post_id(self, page, n=-1):
        return re.findall(r'id="p(\d+)"', page)[n]

    def do(self, who, what, at, n=-1, **more):
        """presses a button of the post, with what stands in the form"""
        post = self.post_id(who(at)[2], n)
        rev = re.search(rf'name="post" value="{post}"><input type="hidden" name="rev" value="(\d+)"', who(at)[2])
        return who('/forum/do/', what=what, post=post, rev=rev[1] if rev else '1', **more)

    def test_from_a_question_to_its_solution(self):
        anna, at, page = self.asked()
        self.assertRegex(at, r'^/forum/1/why-does-the-import-stay-empty/$')
        self.assertIn('Only you can see this', page)
        guest, team = Visitor(self.site), self.signed_in('team@example.org', 'Team')
        self.assertEqual(guest(at)[0], 404, 'the first post of a new member is public at once')
        self.assertNotIn('import stay empty', guest('/forum/')[2])
        self.assertIn('Waiting for you: Why does', self.mails('team@example.org')[0])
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
        self.assertIn('Subject: New answer: Why does', mail)
        self.assertIn('Unpack the ZIP', mail)
        answer = self.post_id(page)
        self.assertEqual(guest('/forum/do/', what='solve', post=answer)[1], '/forum/sign-in/')
        self.assertIn('Solution', anna('/forum/do/', what='solve', post=answer)[2])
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

    def test_codes(self):
        v = Visitor(self.site)
        v('/forum/sign-in/', email='anna@example.org')
        right = self.code('anna@example.org')
        wrong = '000000' if right != '000000' else '111111'
        self.assertEqual(Visitor(self.site)('/forum/code/', code=right)[0], 410, 'the code works in another browser')
        for _ in range(6):
            self.assertEqual(v('/forum/code/', code=wrong)[0], 400)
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
        self.assertEqual(ben('/forum/forget/', posts='1', sure='1')[1], '/forum/')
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
        self.do(team, 'unblock', at)
        spam('/forum/sign-in/', email='spam@example.org')
        self.assertEqual(spam('/forum/code/', code=self.code('spam@example.org'))[0], 200)

    def test_an_old_page_does_nothing_to_something_else(self):
        _, at, page = self.asked('ben@example.org')
        team, old = self.signed_in('team@example.org', 'Team'), self.post_id(page)
        self.assertIn('Delete this question', self.do(team, 'delete', at)[2])
        self.do(team, 'delete', at, sure='1')
        _, new, page = self.asked('cleo@example.org', 'Another question altogether')
        self.assertNotEqual((new, self.post_id(page)), (at, old), 'a number is given twice')
        self.assertEqual(team('/forum/do/', what='delete', post=old, rev='1', sure='1')[0], 404)
        self.assertEqual(team(new)[0], 200)

    def test_nobody_publishes_or_overwrites_what_they_have_not_seen(self):
        ben, at, page = self.asked('ben@example.org')
        team, post = self.signed_in('team@example.org', 'Team'), self.post_id(page)
        ben(f'/forum/edit/?post={post}', title='Changed while the team was reading', body='With a name in it.', rev='1')
        page = team('/forum/do/', what='approve', post=post, rev='1')[2]
        self.assertIn('was changed in the meantime', page)
        self.assertIn('With a name in it.', page)
        self.assertEqual(Visitor(self.site)(at)[0], 404)
        status, _, page, _ = team(f'/forum/edit/?post={post}', title='What the team wants to write', body='Mine', rev='1')
        self.assertEqual(status, 409)
        self.assertIn('Mine</textarea>', page)
        self.assertIn('With a name in it.', page)
        self.assertEqual(self.do(team, 'approve', at)[0], 200)
        self.assertEqual(Visitor(self.site)(at)[0], 200)

    def test_a_hidden_question_is_silent(self):
        ben, at, _ = self.asked('ben@example.org')
        team = self.signed_in('team@example.org', 'Team')
        self.do(team, 'approve', at)
        cleo = self.signed_in('cleo@example.org', 'Cleo')
        cleo('/forum/1/answer/', body='A first answer, which waits.')
        self.do(team, 'hide', at, n=0)
        before = len(self.mails('ben@example.org'))
        self.assertEqual(team('/forum/1/answer/', body='Words for nobody.')[0], 409)
        self.do(team, 'approve', at)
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
        self.assertEqual(v('/forum/code/', code=first)[0], 410)
        self.assertIn('We sent you a new code', v('/forum/code/', again='1')[2])
        self.assertEqual(v('/forum/code/', code=self.code('anna@example.org'))[1].split('#')[0], '/forum/1/why-does-the-import-stay-empty/')
        self.assertIn('Anna', v('/forum/1/')[2])

    def test_search_reaches_everything_and_short_names(self):
        old = self.tmp / 'old.json'
        old.write_text(json.dumps([{'old': n, 'title': f'Which coregistration for case {n}?', 'posts': [{'body': 'A CT scan.', 'created': 1500000000 + n, 'team': False, 'answer': False}]} for n in range(1, 26)]))
        self.bring(old)
        v = Visitor(self.site)
        pages = [v(f'/forum/?q=coregistration&page={n}')[2] for n in (1, 2)]
        found = [re.findall(r'for case (\d+)\?</span>', page) for page in pages]
        self.assertEqual([len(f) for f in found], [20, 5])
        self.assertEqual(found[0][0], '25', 'the newest stands first')
        self.assertEqual(len(set(found[0] + found[1])), 25)
        self.assertIn('q=coregistration&amp;page=2', pages[0])
        self.assertIn('for case', v('/forum/?q=CT')[2])
        self.assertNotIn('for case', v('/forum/?q=ca')[2])
        self.assertIn('Where is the VTA saved?', v('/forum/?q=stimulations')[2], 'a word of the answer finds a common question')

    def bring(self, file):
        subprocess.run(['php', ROOT / 'server/forum/import.php', file], check=True, capture_output=True, env=dict(os.environ, LEAD_FORUM_CONFIG=str(self.tmp / 'config.json')))

    def care(self, *more):
        subprocess.run(['php', ROOT / 'server/forum/care.php', *map(str, more)], check=True, capture_output=True, env=dict(os.environ, LEAD_FORUM_CONFIG=str(self.tmp / 'config.json')))

    def test_a_copy_that_is_put_back(self):
        ben, at, _ = self.asked('ben@example.org')
        copy, = self.tmp.glob('backup-*.sqlite')
        copy.unlink()
        self.care()
        copy, = self.tmp.glob('backup-*.sqlite')
        os.utime(copy, (time.time() - 3600,) * 2)
        ben('/forum/forget/', posts='1', sure='1')
        cleo = self.asked('cleo@example.org', 'Written after the copy was made')[0]
        self.care('restore', copy)
        self.assertEqual(cleo('/forum/account/')[1], '/forum/sign-in/')
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute('SELECT (SELECT COUNT(*) FROM people), (SELECT COUNT(*) FROM topics)').fetchone(), (0, 0), 'a deleted account came back')
        self.assertEqual(Visitor(self.site)('/forum/')[0], 200)
        old = time.time() - 8 * 86400
        for file in self.tmp.glob('*-*.sqlite'):
            os.utime(file, (old, old))
        self.care()
        self.assertEqual(len(list(self.tmp.glob('*-*.sqlite'))), 1, 'copies stay for longer than a week')

    def test_a_busy_forum_gives_the_words_back(self):
        ben, at, _ = self.asked('ben@example.org')
        with contextlib.closing(sqlite3.connect(self.db, isolation_level=None)) as db:
            db.execute('BEGIN IMMEDIATE')
            status, _, page, _ = ben('/forum/ask/', title='A question at a bad moment', body='These words took an hour.')
        self.assertEqual(status, 503)
        self.assertIn('These words took an hour.</textarea>', page)

    def test_in_a_folder_of_the_site(self):
        self.doCleanups()
        self.setUp('/dev')
        anna = Visitor(self.site)
        page = anna('/dev/forum/ask/')[2]
        self.assertIn('action="/dev/forum/ask/"', page)
        self.assertNotRegex(page, r'(href|action)="/(?!dev/)')
        status, at, page, _ = anna('/dev/forum/ask/', title='Why does the import stay empty?', body='See [this](https://a.org/ href="/x").', name='Anna', email='anna@example.org')
        self.assertEqual((status, at), (200, '/dev/forum/code/'), page)
        self.assertEqual({c.path for c in anna.jar}, {'/dev/forum/'})
        status, at, page, _ = anna('/dev/forum/code/', code=self.code('anna@example.org'))
        self.assertEqual((status, at.split('#')[0]), (200, '/dev/forum/1/why-does-the-import-stay-empty/'))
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
        anna, at, _ = self.asked()
        page = anna('/forum/')[2]
        self.assertIn('Old forum, 2018', page)
        self.assertNotIn('the atlases use', page, 'the same question came in twice')
        page = anna('/forum/1/')[2]
        for words in ('Lead-DBS team', 'Solution', 'From the old forum, 2018'):
            self.assertIn(words, page)
        self.assertNotIn('<textarea', page)
        self.assertEqual(anna('/forum/1/answer/', body='Me too')[0], 403)
        self.assertNotIn('MNI space', anna('/forum/?show=open')[2])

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
