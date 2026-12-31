#!/usr/bin/env python3
"""Seal the latest sanitized forum copy and journal for transfer to independent storage.

Run after care.php. The server needs only the lab's public recipient certificate.
The private decryption key belongs on a separate recovery machine.
"""
import argparse
import contextlib
import fcntl
import os
from pathlib import Path
import sqlite3
import subprocess
import tarfile
import tempfile
import time


def seal(folder, certificate, output):
    if output.exists() or output.is_symlink():
        raise FileExistsError('Choose a new backup name')
    if folder.stat().st_mode & 0o077:
        raise PermissionError('The forum folder must be private')
    subprocess.run(['openssl', 'x509', '-in', certificate, '-noout', '-checkend', '0'],
                   check=True, stdout=subprocess.DEVNULL)
    copy = max(folder.glob('backup-????-??-??.sqlite'), default=None)
    if not copy:
        raise ValueError('Run care.php first')
    journal, ids = folder / 'gone.log', folder / 'ids'
    if any(p.is_symlink() or not p.is_file() for p in (copy, journal, ids, folder / 'gone.lock')):
        raise ValueError('A recovery file is missing or is a link')
    # A renamed backup remains pinned by its open descriptor. Only the two small journal
    # files need to be read under lock. Keep posts and credentials out of operator logs.
    with copy.open('rb') as snapshot, contextlib.closing(sqlite3.connect(
            copy.resolve().as_uri() + '?mode=ro&immutable=1', uri=True)) as db:
        if not os.path.samestat(os.fstat(snapshot.fileno()), copy.stat()):
            raise ValueError('Backup changed during export. Retry after care.php finishes')
        if db.execute('PRAGMA user_version').fetchone()[0] not in (9, 10, 11) or db.execute('PRAGMA quick_check').fetchone()[0] != 'ok':
            raise ValueError('Incompatible or damaged backup')
        taken, = db.execute('SELECT taken FROM copy').fetchone()
        if not 0 <= time.time() - taken < 36 * 3600:
            raise ValueError('Run care.php to refresh the backup')
        tables = ['sessions', 'codes', 'rates']
        if db.execute('PRAGMA user_version').fetchone()[0] >= 11:
            tables.extend(['reads', 'review_mail'])
        for table in tables:
            if db.execute('SELECT 1 FROM ' + table + ' LIMIT 1').fetchone():
                raise ValueError('Backup contains disposable sign-in data')
        with tempfile.NamedTemporaryFile(dir=output.parent) as temp:
            with subprocess.Popen(['openssl', 'cms', '-encrypt', '-binary', '-outform', 'DER',
                                   '-aes-256-gcm', certificate], stdin=subprocess.PIPE, stdout=temp) as proc:
                with proc.stdin, tarfile.open(fileobj=proc.stdin, mode='w|gz') as archive:
                    archive.addfile(archive.gettarinfo(fileobj=snapshot, arcname=copy.name), snapshot)
                    with (folder / 'gone.lock').open('rb') as lock, ids.open('rb') as high:
                        fcntl.flock(lock, fcntl.LOCK_SH)
                        fcntl.flock(high, fcntl.LOCK_SH)
                        with journal.open('rb') as changes:
                            start = changes.readline().split()
                            if len(start) != 4 or start[1] != b'start' or int(start[0]) >= taken or not high.read().isdigit():
                                raise ValueError('Recovery journal or ID record incomplete')
                            for stream in (changes, high):
                                stream.seek(0)
                                archive.addfile(archive.gettarinfo(fileobj=stream, arcname=Path(stream.name).name), stream)
                if proc.wait():
                    raise RuntimeError('Encryption failed')
            os.fsync(temp.fileno())
            os.link(temp.name, output)  # publish only a complete archive, never overwrite a previous one


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('folder', 'certificate', 'output'):
        parser.add_argument(name, type=Path)
    seal(**vars(parser.parse_args()))
