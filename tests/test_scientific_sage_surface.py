"""Bounded surface request and immutable worker output checks."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import uuid

WORKER = Path(__file__).resolve().parents[1] / 'tools' / 'scientific-sage-surface.py'


class SurfaceChecks(unittest.TestCase):
    def request(self, directory, parameters):
        value = {'schemaVersion': 1, 'runId': uuid.uuid4().hex, 'runtimeId': 'sage-wsl',
                 'recipeId': 'sage.surface.v1', 'operation': 'surface.sample', 'parameters': parameters}
        path = directory / 'request.json'
        path.write_text(json.dumps(value), encoding='utf-8')
        return path

    def test_executable_text_is_rejected_without_sage_import(self):
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)
            path = self.request(directory, {'fixture': '__import__("os")', 'gridSize': 9})
            command = [sys.executable, str(WORKER), '--request', str(path)]
            first = subprocess.run(command, capture_output=True, text=True, timeout=10)
            self.assertEqual(first.returncode, 2, first.stderr)
            saved = (directory / 'results.json').read_bytes()
            result = json.loads(saved)
            self.assertEqual(result['diagnostics'][0]['code'], 'unsupported-fixture')
            self.assertIsNone(result['result'])
            second = subprocess.run(command, capture_output=True, text=True, timeout=10)
            self.assertEqual(second.returncode, 1)
            self.assertEqual((directory / 'results.json').read_bytes(), saved)

    def test_grid_size_and_extra_parameters_rejected(self):
        for parameters in ({'fixture': 'paraboloid', 'gridSize': 17},
                           {'fixture': 'paraboloid', 'gridSize': 9, 'expression': 'x+y'}):
            with self.subTest(parameters=parameters), tempfile.TemporaryDirectory() as folder:
                directory = Path(folder)
                path = self.request(directory, parameters)
                result = subprocess.run([sys.executable, str(WORKER), '--request', str(path)],
                                        capture_output=True, text=True, timeout=10)
                self.assertEqual(result.returncode, 2, result.stderr)
                saved = json.loads((directory / 'results.json').read_text(encoding='utf-8'))
                self.assertEqual(saved['diagnostics'][0]['code'], 'unsupported-fixture')


if __name__ == '__main__':
    unittest.main()
