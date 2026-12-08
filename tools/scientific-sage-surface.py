"""Fixed, bounded Sage surface sampler. No source text is evaluated."""
import argparse
import json
from pathlib import Path
import re
import sys
import time

RECIPE = 'sage.surface.v1'
RUN_ID = re.compile(r'[0-9a-f]{32}\Z')


def checked_request(path):
    if path.stat().st_size > 8192:
        raise ValueError('request-too-large: surface request exceeds 8 KiB')
    request = json.loads(path.read_text(encoding='utf-8-sig'))
    fields = {'schemaVersion', 'runId', 'runtimeId', 'recipeId', 'operation', 'parameters'}
    if not isinstance(request, dict) or not fields.issubset(request) or set(request) - fields - {'workingDirectory'}:
        raise ValueError('invalid-request: expected the fixed surface envelope')
    if (type(request['schemaVersion']) is not int or request['schemaVersion'] != 1
            or not isinstance(request['runId'], str) or not RUN_ID.fullmatch(request['runId'])
            or request['runtimeId'] != 'sage-wsl' or request['recipeId'] != RECIPE
            or request['operation'] != 'surface.sample'
            or request['parameters'] != {'fixture': 'paraboloid', 'gridSize': 9}):
        raise ValueError('unsupported-fixture: only the 9 by 9 paraboloid is registered')
    return request


def geometry():
    from sage.all import QQ
    from sage.version import version
    vertices = []
    for row in range(9):
        y = QQ(row - 4) / 2
        for column in range(9):
            x = QQ(column - 4) / 2
            z = x*x + y*y
            vertices.append([str(x), str(y), str(z)])
    triangles = []
    for row in range(8):
        for column in range(8):
            a = row * 9 + column
            triangles.extend([[a, a + 1, a + 9], [a + 1, a + 10, a + 9]])
    return {'fixture': 'paraboloid', 'gridSize': 9, 'vertices': vertices,
            'triangles': triangles, 'verified': True}, version


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--request', type=Path, required=True)
    args = parser.parse_args()
    path = args.request.resolve(strict=True)
    if (path.parent / 'results.json').exists():
        raise ValueError('immutable-run: result already exists')
    started = time.monotonic()
    request = {}
    try:
        request = checked_request(path)
        value, sage_version = geometry()
        state, diagnostics, versions, exit_code = 'succeeded', [], {'sage': sage_version}, 0
    except (ValueError, KeyError, TypeError, json.JSONDecodeError) as error:
        value, versions, exit_code, state = None, {}, 2, 'failed'
        code, _, message = str(error).partition(': ')
        diagnostics = [{'severity': 'error', 'code': code if message else 'invalid-request', 'message': (message or str(error))[:400]}]
    except Exception as error:
        value, versions, exit_code, state = None, {}, 1, 'failed'
        diagnostics = [{'severity': 'error', 'code': 'worker-error', 'message': str(error)[:400]}]
    result = {'schemaVersion': 1, 'runId': request.get('runId'), 'runtimeId': 'sage-wsl',
              'recipeId': RECIPE, 'operation': 'surface.sample', 'state': state,
              'exitCode': exit_code, 'durationMs': round((time.monotonic() - started) * 1000),
              'versions': versions, 'validatedCapabilities': [], 'result': value,
              'diagnostics': diagnostics, 'artifacts': [], 'logReference': 'full.log',
              'scope': 'Fixed Sage paraboloid sample; unqualified 3D consumer.'}
    with (path.parent / 'results.json').open('x', encoding='utf-8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')
    print(json.dumps(result, separators=(',', ':'), allow_nan=False), flush=True)
    return exit_code


if __name__ == '__main__':
    sys.exit(main())
