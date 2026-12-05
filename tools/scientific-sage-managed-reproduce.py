"""Run two independent Sage exact suites and save candidate reproducibility evidence."""

import argparse
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys
import uuid


ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / 'tools'
SPEC = importlib.util.spec_from_file_location('sage_reproduce', TOOLS / 'scientific-sage-reproduce.py')
REPRO = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(REPRO)
RUN = re.compile(r'^[0-9a-f]{32}$')
CAPABILITIES = ['math.matrix.solve', 'math.number-field.quadratic',
                'math.polynomial.factor', 'math.rational.add']


def write(path, value):
    with path.open('x', encoding='utf-8') as stream:
        json.dump(value, stream, indent=2, sort_keys=True, allow_nan=False)
        stream.write('\n')


def run(output_root, distro):
    if Path(output_root).is_symlink():
        raise ValueError('The managed output root cannot be a symbolic link.')
    output_root = Path(output_root).resolve(strict=True)
    if not output_root.is_dir():
        raise ValueError('The managed output root must be a real directory.')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,63}', distro):
        raise ValueError('Invalid WSL distribution name.')
    parent = REPRO.read(output_root / 'request.json', 65536)
    if (parent.get('schemaVersion') != 1 or not RUN.fullmatch(parent.get('runId', ''))
            or parent.get('runtimeId') != 'sage-wsl'
            or parent.get('recipeId') != 'sage.reproduce-exact'):
        raise ValueError('The managed Sage request is invalid.')
    lower = parent.get('parameters', {}).get('lowerQualification', {})
    records = lower.get('records', [])
    if (len(records) != len(CAPABILITIES)
            or any(not isinstance(item, dict) for item in records)
            or sorted(item.get('capabilityId', '') for item in records) != sorted(CAPABILITIES)
            or any(not re.fullmatch(r'[0-9a-f]{64}', item.get('recordId', '')) for item in records)):
        raise ValueError('Current Sage L3 qualification record IDs are required.')
    snapshot = REPRO.repository_snapshot(ROOT)
    if snapshot['dirty']:
        raise ValueError('Commit Sage sources before managed reproducibility.')
    directories = [output_root / name for name in ('first', 'second')]
    for directory in directories:
        directory.mkdir(mode=0o700)
        request = {'schemaVersion': 1, 'runId': uuid.uuid4().hex,
                   'runtimeId': 'sage-wsl', 'recipeId': 'sage.qualify-exact',
                   'operation': 'sage.qualify-exact'}
        write(directory / 'request.json', request)
        print(f'[stage] Independent Sage suite: {directory.name}', flush=True)
        subprocess.run([sys.executable, '-u', str(TOOLS / 'scientific-sage-qualify.py'),
                        '--output-root', str(directory), '--distro', distro],
                       cwd=ROOT, timeout=480, check=True)
        result = REPRO.read(directory / 'results.json')
        if (result.get('state') != 'succeeded'):
            raise ValueError(f'{directory.name} Sage qualification failed.')
        write(directory / 'acceptance.json', {
            'schemaVersion': 1, 'kind': 'sage.exact-l3-acceptance',
            'sourceCommit': snapshot['commit'],
            'suiteId': result['sageExactEvidence']['suiteId'],
            'cases': len(result['sageExactEvidence']['cases']),
            'resultSha256': REPRO.sha(directory / 'results.json')})
    record_path = output_root / 'reproducibility.json'
    record = REPRO.seal(argparse.Namespace(source_root=ROOT, first=directories[0],
                                           second=directories[1], python=Path(sys.executable),
                                           output=record_path))
    REPRO.verify(record_path)
    if record['caseCount'] != 12 or record['qualificationLevel'] != 'candidate-L4':
        raise ValueError('The candidate Sage record is incomplete.')
    evidence = {'verdict': 'reproduced', 'qualificationLevel': 'candidate-L4',
                'lowerQualification': lower,
                'recordPath': 'reproducibility.json',
                'recordSha256': REPRO.sha(record_path),
                'sourceCommit': record['sourceCommit'],
                'caseCount': record['caseCount'],
                'normalizedCasesSha256': record['normalizedCasesSha256'],
                'runs': [{'runId': item['runId'], 'resultSha256': item['resultSha256']}
                         for item in record['runs']]}
    result = {'schemaVersion': 1, 'runId': parent['runId'], 'runtimeId': 'sage-wsl',
              'recipeId': 'sage.reproduce-exact', 'operation': 'sage.reproduce-exact',
              'state': 'succeeded', 'exitCode': 0,
              'versions': {'sage': record['sageVersion']},
              'validatedCapabilities': CAPABILITIES,
              'diagnostics': [], 'sageReproducibilityEvidence': evidence,
              'artifacts': [{'path': 'reproducibility.json', 'mediaType': 'application/json',
                             'bytes': record_path.stat().st_size, 'sha256': REPRO.sha(record_path)},
                            {'path': 'reproducibility.json.sha256', 'mediaType': 'text/plain',
                             'bytes': Path(str(record_path) + '.sha256').stat().st_size,
                             'sha256': REPRO.sha(str(record_path) + '.sha256')}]}
    write(output_root / 'results.json', result)
    print('[pass] Two independent Sage suites reproduced all 12 exact cases.', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output-root', required=True, type=Path)
    parser.add_argument('--distro', required=True)
    args = parser.parse_args()
    try:
        run(args.output_root, args.distro)
    except Exception as error:
        print(f'[fail] Managed Sage reproducibility: {error}', file=sys.stderr, flush=True)
        sys.exit(1)
