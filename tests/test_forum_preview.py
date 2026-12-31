"""Exercise the actual preview package before upload. Run with the staged dev directory as argument."""
import http.client
import http.cookiejar
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlencode
from urllib.request import Request


HOST = 'www.lead-dbs.org'
ORIGIN = 'https://' + HOST
EMAIL = 'member@example.org'


def signup(port, outbox):
    cookies = http.cookiejar.CookieJar()

    def visit(path, status=200, location=None, host=HOST, **form):
        # Model HTTPS cookies and browser origins, but connect only to loopback and never follow a redirect.
        origin = 'https://' + host
        request = Request(origin + path, headers={'Host': host})
        if form:
            request.data = urlencode(form).encode()
            request.add_header('Content-Type', 'application/x-www-form-urlencoded')
            request.add_header('Origin', origin)
        cookies.add_cookie_header(request)
        client = http.client.HTTPConnection('127.0.0.1', port, timeout=10)
        try:
            client.request(request.get_method(), path, request.data, dict(request.header_items()))
            with client.getresponse() as response:
                actual = response.status, response.getheader('Location')
                if actual != (status, location):
                    raise AssertionError(f'{request.get_method()} {request.full_url} returned {actual}, expected {(status, location)}')
                cookies.extract_cookies(response, request)
                return response.read().decode()
        finally:
            client.close()

    sign_in, code, account = '/dev/forum/sign-in/', '/dev/forum/code/', '/dev/forum/account/'
    visit(sign_in, 302, ORIGIN + sign_in, host='lead-dbs.org')
    page = visit(sign_in)
    if 'preview-banner' not in page or 'data-forum-active' not in page:
        raise AssertionError('The preview shell must have the forum enabled')
    if f'method="post" action="{sign_in}"' not in page or 'name="email"' not in page:
        raise AssertionError('Missing sign-in form under /dev/')
    visit(sign_in, 303, code, email=EMAIL)
    page = visit(code)
    if f'method="post" action="{code}"' not in page or 'name="code"' not in page or EMAIL not in page:
        raise AssertionError('Missing verification form for the new member')
    mails = list(outbox.iterdir())
    if len(mails) != 1:
        raise AssertionError(f'Expected one verification email, found {len(mails)}')
    message = mails[0].read_text()
    match = re.search(r'Your code: (\d{6})\b', message)
    if not match or not message.startswith(f'To: {EMAIL}\n'):
        raise AssertionError('Missing verification email for the new member')
    tokens = re.findall(r'name="challenge" value="([^"]+)"', page)
    if len(tokens) != 2 or tokens[0] != tokens[1]:
        raise AssertionError('Verification and resend must refer to the same email')
    visit(code, 303, account, code=match[1], challenge=tokens[0])
    page = visit(account)
    if EMAIL not in page or f'action="{account}"' not in page or 'name="first"' not in page:
        raise AssertionError('The signed-in member could not open their account')


def check(stage, tmp):
    # PHP's CLI server uses index.php directly and cannot apply Apache's rewrite rules.
    if not (stage / 'forum/.htaccess').is_file():
        raise AssertionError('The preview package is missing forum/.htaccess')
    web, outbox, config = tmp / 'web', tmp / 'outbox', tmp / 'config.json'
    web.mkdir()
    (web / 'dev').symlink_to(stage.resolve(), target_is_directory=True)
    outbox.mkdir()
    config.write_text(json.dumps({'site': ORIGIN + '/dev/', 'key': 'k' * 40, 'from': 'forum@example.org',
                                  'database': str(tmp / 'forum.sqlite'), 'delivery': 'outbox', 'outbox': str(outbox)}))
    # A regular member never invokes the moderator dependency. Load it from the package separately.
    env = {'PATH': os.environ['PATH'], 'LEAD_FORUM_CONFIG': str(config)}
    subprocess.run(['php', '-r', r"require 'vendor/autoload.php'; exit(class_exists(\OTPHP\TOTP::class) ? 0 : 1);"],
                   cwd=stage / 'forum', env=env, check=True)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    command = ['php', '-d', 'sendmail_path=/bin/false', '-S', f'127.0.0.1:{port}', '-t', web, stage / 'forum/index.php']
    with subprocess.Popen(command, env=env) as server:
        try:
            for _ in range(100):
                if server.poll() is not None:
                    raise RuntimeError('Preview PHP server exited during startup')
                try:
                    socket.create_connection(('127.0.0.1', port), 1).close()
                    break
                except OSError:
                    time.sleep(.05)
            signup(port, outbox)
        finally:
            server.terminate()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='forum-preview-') as tmp:
        check(Path(sys.argv[1]), Path(tmp))
