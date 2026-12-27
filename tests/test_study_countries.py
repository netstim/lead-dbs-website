"""tools/study_countries.py without the network: OpenAlex's answers are made up here."""
import importlib.util
from pathlib import Path
import unittest

SPEC = importlib.util.spec_from_file_location('study_countries', Path(__file__).resolve().parents[1] / 'tools/study_countries.py')
s = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(s)

STUDIES = [{'url': 'https://doi.org/10.1000/A'}, {'url': 'https://doi.org/10.1000/b'}, {'url': 'https://example.org/none'}]


def work(doi, *authors):
    return {'doi': 'https://doi.org/' + doi, 'authorships': [{'countries': list(a)} for a in authors]}


class StudyCountries(unittest.TestCase):
    def test_every_country_once(self):
        self.assertEqual(s.countries_of(work('10.1000/a', ['DE'], ['US', 'DE'], [])), ['276', '840'])

    def test_a_known_study_is_not_asked_for_again(self):
        asked = []
        def ask(url):
            asked.append(url)
            return {'results': [work('10.1000/B', ['CN'])]}, {}
        self.assertEqual(s.update(STUDIES, {'10.1000/a': ['276'], '10.1000/gone': ['840']}, ask), {'10.1000/a': ['276'], '10.1000/b': ['156']})
        self.assertEqual(len(asked), 1)
        self.assertNotIn('10.1000%2Fa', asked[0])

    def test_one_without_countries_stays_open(self):
        self.assertEqual(s.update(STUDIES, {}, lambda url: ({'results': [work('10.1000/a', []), work('10.1000/other', ['US'])]}, {})), {})

    def test_no_answer_or_a_new_code_is_an_error(self):
        for answer in (None, {'results': [work('10.1000/a', ['ZZ'])]}):
            with self.assertRaises(s.SourceError):
                s.update(STUDIES, {}, lambda url: (answer, {}))


if __name__ == '__main__':
    unittest.main()
