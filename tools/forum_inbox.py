"""Time a single preview sign-in email to a dedicated, opt-in IMAP inbox.

Never submit the code, read message bodies, change flags or log raw responses.
"""
import imaplib
import os
import re
import ssl
import time
from datetime import timezone
from email import message_from_bytes, policy

POLL, TARGET, TIMEOUT = 3, 60, 180  # seconds from the start of the HTTP request
SETTINGS = ('HETZNER_DEV_USERNAME', 'HETZNER_DEV_PASSWORD', 'FORUM_IMAP_HOST', 'FORUM_IMAP_USER',
            'FORUM_IMAP_PASSWORD', 'FORUM_INBOX_ADDRESS', 'FORUM_INBOX_SENDER')


def matches(headers, recipient, sender, requested):
    message = message_from_bytes(headers, policy=policy.default)
    for key, address in [('From', sender), ('To', recipient)]:
        if not message.get(key) or [a.addr_spec.lower() for a in message[key].addresses] != [address.lower()]:
            return False
    if not re.fullmatch(r'[0-9]{6} is your code for the Lead-DBS forum', message.get('Subject', '')):
        return False
    # A previous delayed message can also be new to the mailbox. Allow for
    # small differences between the clocks on the sending server and runner.
    date = message['Date'].datetime if message.get('Date') else None
    if date and date.tzinfo is None:  # Date ending in -0000 represents UTC.
        date = date.replace(tzinfo=timezone.utc)
    return bool(date and date.timestamp() >= requested - 5)


def checked(result):
    status, data = result
    if status != 'OK':
        raise RuntimeError('IMAP request failed')
    return data


def wait_for_mail(box, first, recipient, sender, requested, start):
    while time.monotonic() - start < TIMEOUT:
        checked(box.noop())
        uids = checked(box.uid('SEARCH', None, 'UID', f'{first}:*'))[0]
        for uid in sorted(map(int, uids.split())):
            # IMAP ranges are bidirectional. first:* can include the last old UID.
            if uid < first:
                continue
            first = uid + 1
            data = checked(box.uid('FETCH', str(uid), '(BODY.PEEK[HEADER.FIELDS (FROM TO DATE SUBJECT)])'))
            for part in data:
                if isinstance(part, tuple) and matches(part[1], recipient, sender, requested):
                    return time.monotonic() - start
        time.sleep(POLL)
    return None


def monitor(request_code):
    env = os.environ
    if env.get('FORUM_INBOX_ENABLED') != 'true' or not all(env.get(key) for key in SETTINGS):
        print('Configure the dedicated forum test mailbox and enable the inbox check first.')
        return 1
    recipient = env['FORUM_INBOX_ADDRESS']
    stage = 'opening the test inbox'
    try:
        with imaplib.IMAP4_SSL(env['FORUM_IMAP_HOST'], ssl_context=ssl.create_default_context(), timeout=15) as box:
            checked(box.login(env['FORUM_IMAP_USER'], env['FORUM_IMAP_PASSWORD']))
            checked(box.select('INBOX', readonly=True))
            first = int(box.response('UIDNEXT')[1][0])
            stage = 'requesting a sign-in code'
            start, requested = time.monotonic(), time.time()
            timing = request_code(recipient)
            if match := re.search(r'\bmail;dur=([0-9]{1,8})\b', timing):
                print(f'Forum mail handoff took {int(match[1])} ms.')
            stage = 'checking for the new sign-in email'
            elapsed = wait_for_mail(box, first, recipient, env['FORUM_INBOX_SENDER'], requested, start)
    except Exception:
        # Neither the provider nor a network library may put secrets in job logs.
        print(f'Forum delivery check failed while {stage}.')
        return 1
    if elapsed is None:
        print(f'No matching sign-in email appeared in the inbox within {TIMEOUT} seconds.')
        return 1
    print(f'Observed the sign-in email in the inbox after {elapsed:.1f} seconds (target {TARGET} seconds).')
    return int(elapsed > TARGET)


if __name__ == '__main__':
    from forum_deployed import request_code
    raise SystemExit(monitor(request_code))
