"""Check the real preview after sync. The default probe sends no mail and creates no account."""
import base64
import http.client
import os
from urllib.parse import urlencode


BARE = 'lead-dbs.org'
HOST = 'www.lead-dbs.org'
ORIGIN = 'https://' + HOST
SIGN_IN = '/dev/forum/sign-in/'


def credentials():
    user = os.getenv('HETZNER_DEV_USERNAME')
    password = os.getenv('HETZNER_DEV_PASSWORD')
    if not user and not password:
        return None
    if not user or not password or ':' in user:
        raise RuntimeError('Check HETZNER_DEV_USERNAME and HETZNER_DEV_PASSWORD. Both are required.')
    return 'Basic ' + base64.b64encode(f'{user}:{password}'.encode()).decode()


def visit(host, auth=None, email=None):
    # No automatic redirects. Even on the bare host, a redirect can never choose where credentials go.
    if host not in (HOST, BARE) or (email is not None and (host != HOST or not auth)):
        raise ValueError('Unexpected forum destination')
    headers = {'Cache-Control': 'no-cache'}
    if auth:
        headers['Authorization'] = auth
    body = None
    if email is not None:
        headers.update({'Origin': ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded'})
        body = urlencode({'email': email}).encode()
    client = http.client.HTTPSConnection(host, timeout=15)
    try:
        client.request('GET' if body is None else 'POST', SIGN_IN, body, headers)
        with client.getresponse() as response:
            return response.status, response.headers, response.read(1_000_000)
    except (OSError, http.client.HTTPException):
        raise RuntimeError(f'Could not reach forum sign-in on {host}.') from None
    finally:
        client.close()


def request_code(email):
    """For the separate inbox monitor only. No cookie, sign-in or redirect handling."""
    auth = credentials()
    if not auth or not email:
        raise RuntimeError('Inbox check requires preview credentials and a dedicated mailbox.')
    status, headers, _ = visit(HOST, auth, email)
    if status != 303 or headers.get('Location') != '/dev/forum/code/':
        raise RuntimeError(f'Preview did not accept the sign-in request (HTTP {status}).')
    return headers.get('Server-Timing', '')


def check(*, require_auth=False):
    if os.getenv('DEV_URL', ORIGIN + '/dev/').rstrip('/') != ORIGIN + '/dev':
        raise RuntimeError('This check is restricted to the configured Lead-DBS preview.')
    for host in (BARE, HOST):
        status, headers, _ = visit(host)
        if status != 401 or not headers.get('WWW-Authenticate', '').lower().startswith('basic '):
            raise RuntimeError(f'Expected the preview password prompt on {host} (HTTP {status}).')
    print('Both preview sign-in URLs require a password.')
    auth = credentials()
    if not auth:
        if require_auth:
            raise RuntimeError('Preview login required to verify sign-in after deploy.')
        print('::warning::Authenticated sign-in check skipped. Set HETZNER_DEV_USERNAME and HETZNER_DEV_PASSWORD.')
        return

    # Start on each host. Only the canonical page can show a form or receive its POST.
    for host in (BARE, HOST):
        if host == BARE:
            status, headers, _ = visit(BARE, auth)
            if status != 302 or headers.get('Location') != ORIGIN + SIGN_IN:
                raise RuntimeError(f'Unexpected bare-domain sign-in redirect (HTTP {status}).')
        status, _, page = visit(HOST, auth)
        if status != 200 or not all(marker in page for marker in (
                b'preview-banner', b'data-forum-active', b'method="post" action="/dev/forum/sign-in/"', b'name="email"')):
            raise RuntimeError(f'Missing preview sign-in form after starting on {host} (HTTP {status}).')
        status, _, page = visit(HOST, auth, email='')
        if status != 400 or b'id="email-wrong"' not in page:
            raise RuntimeError(f'Empty sign-in did not reach email validation from {host} (HTTP {status}).')
        print(f'Sign-in from {host} reached email validation.')


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--require-auth', action='store_true', help='Fail if the authenticated form cannot be checked.')
    check(require_auth=parser.parse_args().require_auth)
