"""Cross-field and bounded manifest checks independent of a Sage installation."""

import copy
import json
from pathlib import Path
import unittest

from contracts.sage_output_v1 import ManifestError, validate_manifest

FIXTURE = json.loads((Path(__file__).resolve().parents[1] / 'contracts' / 'sage_output_v1' / 'fixtures' / 'minimal.json').read_text(encoding='utf-8'))


class SageOutputManifestChecks(unittest.TestCase):
    def reject(self, change, code):
        value = copy.deepcopy(FIXTURE)
        change(value)
        with self.assertRaises(ManifestError) as caught:
            validate_manifest(value)
        self.assertEqual(caught.exception.code, code)

    def test_valid_fixture_and_run_identity(self):
        self.assertEqual(validate_manifest(copy.deepcopy(FIXTURE), FIXTURE['runId'])['artifacts'][0]['viewType'], 'typed-result')
        with self.assertRaises(ManifestError) as caught:
            validate_manifest(copy.deepcopy(FIXTURE), 'f' * 32)
        self.assertEqual(caught.exception.code, 'source-mismatch')

    def test_rejections(self):
        self.reject(lambda value: value.update(schemaVersion=2), 'unsupported-version')
        self.reject(lambda value: value['artifacts'][0].update(path='../results.json'), 'unsafe-path')
        self.reject(lambda value: value['artifacts'][0].update(path='exact/results.json\n'), 'unsafe-path')
        self.reject(lambda value: value['artifacts'].append(copy.deepcopy(value['artifacts'][0])), 'duplicate-artifact')
        self.reject(lambda value: value['artifacts'][0].update(bytes=16_777_217), 'limit-exceeded')
        self.reject(lambda value: value['artifacts'][0]['preview'].update(pageSize=101), 'limit-exceeded')
        self.reject(lambda value: value['artifacts'][0].update(itemCount=2), 'limit-exceeded')
        self.reject(lambda value: value['artifacts'][0].update(sha256='c' * 64), 'source-mismatch')
        self.reject(lambda value: value.update(extra=True), 'invalid-manifest')
        self.reject(lambda value: value['artifacts'][0].update(mediaType=['application/json']), 'invalid-manifest')


if __name__ == '__main__':
    unittest.main()
