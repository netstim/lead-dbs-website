"""tools/weekly_check.py without the network."""
import datetime
import importlib.util
from pathlib import Path
import unittest

SPEC = importlib.util.spec_from_file_location('weekly_check', Path(__file__).resolve().parents[1] / 'tools/weekly_check.py')
w = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(w)
TODAY = datetime.date(2026, 12, 24)


class WeeklyCheckTests(unittest.TestCase):
    def test_a_new_version_is_found_and_the_current_one_is_not(self):
        refs = [{'ref': 'refs/tags/' + t} for t in ('v3.2.1', 'v3.3', 'v3.10', 'v4.0-beta', 'nightly')]
        self.assertIn('**3.10**', w.release(refs, '3.3')[0])
        self.assertEqual(w.release(refs, '3.10'), [])
        self.assertEqual(w.release([{'ref': 'refs/tags/v2.1.0'}], '2.1'), [])
        self.assertEqual(w.release([], '3.3'), [])

    def test_retracted_published_and_unfilled_papers(self):
        entry = {'id': 'x', 'short': 'X 2020', 'authors': 'X, Y.', 'title': 'T', 'doi': '10.1/A'}
        records = {'10.1/a': {'updated-by': [{'type': 'corrigendum', 'DOI': '10.1/c'}, {'type': 'retraction', 'DOI': '10.1/r'}],
                              'relation': {'is-preprint-of': [{'id': '10.1/final'}]}}}
        out = w.papers([entry, {'doi': '10.1/new', 'group': 'tools'}], records)
        self.assertEqual(len(out), 3)
        self.assertIn('retracted', out[0])
        self.assertIn('10.1/final', out[1])
        self.assertIn('10.1/new', out[2])
        self.assertEqual(w.papers([entry], {}), [])

    def test_events_without_a_next_date_or_a_registration_page(self):
        meeting = {'title': 'Meeting', 'start': '2026-11-18T15:00', 'text': 'Monthly on Zoom.'}
        workshop = {'title': 'Workshop', 'start': '2027-01-10', 'end': '2027-01-11'}
        self.assertEqual(len(w.events([meeting, workshop], TODAY)), 2)
        self.assertEqual(w.events([dict(meeting, start='2027-02-17T15:00'), dict(workshop, register_url='https://x.org'),
                                   {'title': 'Past', 'start': '2025-01-01', 'text': 'Two days.'}], TODAY), [])

    def test_links_are_read_from_texts_and_data(self):
        found = w.links()
        self.assertGreater(len(found), 200)
        for url in found:
            self.assertNotRegex(url, r'[)\]"\'<>]$|www\.lead-dbs\.org|localhost', url)

    def test_only_pages_that_are_gone_are_reported(self):
        found = {'https://a.org/%d' % i: {'content/x.md'} for i in range(20)}
        self.assertEqual(w.dead_links(found, lambda u: 'page not found' if u.endswith('/7') else ''),
                         ['page not found: <https://a.org/7> (content/x.md)'])
        with self.assertRaises(w.bibliography.SourceError):
            w.dead_links(found, lambda u: 'the server no longer exists')


if __name__ == '__main__':
    unittest.main()
