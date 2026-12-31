"""Verify the forum operator's recovery drill on synthetic, isolated SQLite files."""
import contextlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile
import time
import unittest

from prerequisites import needs

CARE = Path(__file__).resolve().parents[1] / 'server/forum/care.php'


@needs(shutil.which('php'), 'PHP CLI')
class RecoveryTests(unittest.TestCase):
    def setUp(self):
        private = tempfile.TemporaryDirectory(prefix='lead-restore-test-')
        self.addCleanup(private.cleanup)
        self.root = Path(private.name)
        self.db = self.root / 'forum.sqlite'
        self.config = self.root / 'config.json'
        self.config.write_text(json.dumps({'database': str(self.db), 'key': 'k' * 40, 'site': 'http://localhost',
                                           'from': 'forum@example.org', 'demo': True, 'delivery': 'outbox',
                                           'outbox': str(self.root / 'outbox')}))
        self.care()
        self.snapshot, = self.root.glob('backup-*.sqlite')

    def care(self, *args, status=0):
        cmd = subprocess.run(['php', CARE, *args], env=dict(os.environ, LEAD_FORUM_CONFIG=str(self.config)),
                             capture_output=True, text=True, timeout=30)
        self.assertEqual(cmd.returncode, status, cmd.stderr)
        self.assertEqual(list(self.root.glob('verify-*')), [])
        self.assertNotIn(str(self.root), cmd.stdout)
        return json.loads(cmd.stdout) if cmd.stdout else None

    def test_trial_never_opens_or_replaces_the_live_database(self):
        recovery = self.care('check')['recovery']
        self.assertEqual(recovery['backup'], int(self.snapshot.stat().st_mtime))
        self.assertLessEqual(abs(recovery['at'] - time.time()), 60)
        self.assertEqual((self.root / 'recovery.json').stat().st_mode & 0o777, 0o600)
        self.db.unlink()
        (self.root / 'closed').write_text('operator')
        before = {path: path.read_bytes() for path in (self.snapshot, self.root / 'gone.log', self.root / 'ids')}
        self.assertEqual(self.care('verify')['backup'], recovery['backup'])
        self.assertFalse(self.db.exists())
        self.assertEqual((self.root / 'closed').read_text(), 'operator')
        for path, data in before.items():
            self.assertEqual(path.read_bytes(), data)

    def test_a_replacement_with_the_same_size_and_timestamp_is_untested(self):
        another = self.root / 'new.sqlite'
        shutil.copy2(self.snapshot, another)
        another.replace(self.snapshot)
        health = self.care('check')
        self.assertIsNone(health['recovery'])
        self.assertFalse(health['recovery_failed'])
        self.assertEqual(self.care('verify'), self.care('check')['recovery'])

    def test_failure_overrides_previous_success_and_daily_care_recovers(self):
        with contextlib.closing(sqlite3.connect(self.snapshot)) as db, db:
            db.execute('DROP TABLE publications')  # sound SQLite, but the restore cannot complete
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
        before = self.db.read_bytes()
        self.care('verify', status=1)
        self.assertEqual(self.db.read_bytes(), before)
        health = self.care('check', status=1)
        self.assertIsNone(health['recovery'])
        self.assertTrue(health['recovery_failed'])
        self.assertIn('restore test failed', health['issues'])
        self.care()
        self.assertIsNotNone(self.care('check')['recovery'])

    def test_incomplete_journals_do_not_pass(self):
        for name, value in [('ids', 'invalid'), ('gone.log', '1 start 0 0\n2 person')]:
            with self.subTest(name=name):
                path = self.root / name
                before = path.read_bytes()
                path.write_text(value)
                self.care('verify', status=1)
                self.assertTrue(self.care('check', status=1)['recovery_failed'])
                path.write_bytes(before)

    def test_stale_or_incomplete_results_are_not_healthy(self):
        record = self.root / 'recovery.json'
        stale = json.loads(record.read_text())
        stale['at'] -= 37 * 3600
        record.write_text(json.dumps(stale))
        self.assertIn('no recent restore test', self.care('check', status=1)['issues'])
        record.write_text(json.dumps({'at': int(time.time())}))
        self.assertTrue(self.care('check', status=1)['recovery_failed'])
