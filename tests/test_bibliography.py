"""tools/bibliography.py without the network: Zotero's and Crossref's answers are made up here."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

import yaml

SPEC = importlib.util.spec_from_file_location('bibliography', Path(__file__).resolve().parents[1] / 'tools/bibliography.py')
b = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(b)


def item(title='A study', doi='10.1000/a', date='2024-05-01', authors=('Kühn',), kind='journalArticle', added='2024-06-01T00:00:00Z', **data):
    return {'key': 'K', 'meta': {'parsedDate': date}, 'links': {},
            'data': dict({'itemType': kind, 'title': title, 'DOI': doi, 'date': date, 'publicationTitle': 'Brain', 'dateAdded': added,
                          'creators': [{'creatorType': 'author', 'lastName': a, 'firstName': 'A'} for a in authors]}, **data)}


FOUND = {'id': 'madan2026', 'short': 'Madan 2026', 'authors': 'Madan, S., et al.', 'year': 2026,
         'title': 'SPARK-DBS: "a" title', 'journal': 'Brain Stimulation', 'pages': '1–2'}
FILE = '''# a comment
groups:
  - id: methods

papers:
  - id: horn2015
    short: "Horn & Kühn 2015"
    group: toolbox
    authors: "Horn, A., & Kühn, A. A."
    year: 2015
    title: "Lead-DBS"
    doi: "10.1016/j.neuroimage.2014.12.002"
'''


class StudiesTests(unittest.TestCase):
    def test_text_from_publishers_becomes_plain(self):
        self.assertEqual(b.clean('Deep Brain\n   <scp>Stimulation</scp> for <span style="x"> <i>VPS16</i> </span> ‐Related Dystonia'),
                         'Deep Brain Stimulation for VPS16 -Related Dystonia'.replace(' -', '-'))
        self.assertEqual(b.clean('GPi ( <b>GPi‐DBS)</b>.'), 'GPi (GPi-DBS)')
        self.assertEqual(b.clean('Neurology &amp;amp; Psychiatry'), 'Neurology & Psychiatry')
        self.assertEqual(b.clean('p < 0.05 and q > 3'), 'p < 0.05 and q > 3')
        self.assertEqual(b.clean('One - two'), 'One - two')

    def test_newest_first_and_what_does_not_belong_is_named(self):
        studies, left = b.studies_from([
            item('Old', '10.1000/old', '2019'), item('New', '10.1000/new', '2026-11'),
            item('Court case', '10.1000/c', authors=()), item('Too early', '10.1000/e', '2010'),
            item('Code', '10.1000/z', kind='computerProgram'), item('No address', '', url='javascript:alert(1)'),
            item('No date', '10.1000/n', ''), item('https://a.org/b', '10.1000/u')])
        self.assertEqual([s['title'] for s in studies], ['New', 'Old'])
        self.assertEqual({t for t, _, _ in left}, {'Court case', 'Too early', 'Code', 'No address', 'No date', 'https://a.org/b'})
        self.assertEqual(set(studies[0]), {'title', 'authors', 'journal', 'year', 'url'})

    def test_a_study_is_listed_once_as_the_published_paper(self):
        studies, left = b.studies_from([
            item('Gait circuit', '10.1101/1', '2024', kind='preprint', publicationTitle=''),
            item('Gait Circuit.', '10.1038/2', '2025'), item('Something else', '10.1038/2', '2025')])
        self.assertEqual([s['url'] for s in studies], ['https://doi.org/10.1038/2'])
        self.assertEqual([why for _, why, _ in left], ['second copy'] * 2)

    def test_a_shrunken_library_is_not_taken_over(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d, 'studies.json')
            many, _ = b.studies_from([item('Study %d' % i, '10.1000/%d' % i) for i in range(20)])
            self.assertTrue(b.write_studies(many, path))
            before = path.read_text()
            self.assertFalse(b.write_studies(many, path))
            for few in (many[:10], []):
                with self.assertRaises(b.SourceError):
                    b.write_studies(few, path)
            self.assertEqual(path.read_text(), before)
            self.assertEqual(json.loads(before), many)

    def test_the_list_on_the_site_is_sound(self):
        studies = json.loads(Path(b.STUDIES).read_text())
        self.assertGreater(len(studies), 600)
        for s in studies:
            self.assertRegex(s['url'], r'^https?://\S+$')
            self.assertTrue(s['title'] and s['authors'] and s['year'] >= b.FIRST_YEAR, s)
        self.assertEqual([s['year'] for s in studies], sorted((s['year'] for s in studies), reverse=True))


class PapersTests(unittest.TestCase):
    def test_a_doi_and_a_group_are_enough(self):
        new, done, failed = b.fill_papers(FILE + '  - doi: 10.1016/j.brs.2026.103114\n    group: methods\n', lambda doi: dict(FOUND))
        self.assertTrue(new.startswith(FILE), 'the other entries changed')
        paper = yaml.safe_load(new)['papers'][1]
        self.assertEqual(paper, dict(FOUND, doi='10.1016/j.brs.2026.103114', group='methods'))
        self.assertEqual((len(done), failed), (1, []))
        self.assertEqual(b.fill_papers(new, lambda doi: self.fail('asked again'))[0], new)

    def test_what_was_typed_stays(self):
        new, _, _ = b.fill_papers(FILE + '  - doi: https://doi.org/10.1000/x\n    group: tools\n    short: "SPARK"\n    id: ""\n', lambda doi: dict(FOUND))
        paper = yaml.safe_load(new)['papers'][1]
        self.assertEqual((paper['short'], paper['id'], paper['doi']), ('SPARK', 'madan2026', '10.1000/x'))

    def test_a_taken_id_gets_a_letter(self):
        text = FILE + '  - {doi: 10.1000/x, group: tools}\n  - {doi: 10.1000/y, group: tools}\n'
        ids = [p['id'] for p in yaml.safe_load(b.fill_papers(text, lambda doi: dict(FOUND))[0])['papers']]
        self.assertEqual(ids, ['horn2015', 'madan2026', 'madan2026b'])

    def test_wrong_and_double_dois_are_reported_and_left_alone(self):
        text = FILE + '  - {doi: 10.1000/none, group: tools}\n  - {doi: 10.1016/J.neuroimage.2014.12.002, group: tools}\n'
        new, done, failed = b.fill_papers(text, lambda doi: None)
        self.assertEqual((new, done), (text, []))
        self.assertIn('leads to nothing', failed[0])
        self.assertIn('already in the list, as horn2015', failed[1])

    def test_the_file_as_the_browser_editor_may_write_it(self):
        text = 'version: 1\npapers:\n- id: horn2015\n  short: Horn 2015\n  authors: Horn, A.\n  title: Lead-DBS\n  doi: 10.1/x\n- group: tools\n  doi: 10.1000/x\ngroups:\n- id: tools\n'
        new, done, _ = b.fill_papers(text, lambda doi: dict(FOUND))
        data = yaml.safe_load(new)
        self.assertEqual((data['papers'][1]['id'], data['groups']), ('madan2026', [{'id': 'tools'}]))

    def test_names_are_written_like_the_others(self):
        self.assertEqual(b.author_line([{'family': 'Neumann', 'given': 'Wolf-Julian'}, {'family': 'Dembek', 'given': 'Till A'}]),
                         'Neumann, W.-J., & Dembek, T. A.')
        self.assertEqual(b.author_line([{'family': 'A', 'given': 'B'}] * 7), 'A, B., ' * 6 + 'et al.')
        self.assertEqual(b.author_line([{'literal': 'Study Group'}]), 'Study Group')

    def test_the_file_on_the_site_is_left_as_it_is(self):
        text = Path(b.PAPERS).read_text(encoding='utf-8')
        self.assertEqual(b.fill_papers(text, lambda doi: self.fail('incomplete: ' + doi)), (text, [], []))


if __name__ == '__main__':
    unittest.main()
