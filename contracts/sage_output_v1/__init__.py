"""Portable shape and cross-field validation for Sage output manifest v1."""

import re

LIMITS = {
    'maxArtifacts': 16,
    'maxArtifactBytes': 16_777_216,
    'maxRunBytes': 67_108_864,
    'maxRowsPerArtifact': 100_000,
    'maxItemsPerArtifact': 100_000,
    'maxPreviewItems': 100,
}
MEDIA_TYPES = {'application/json', 'text/csv', 'text/tab-separated-values', 'image/svg+xml'}
VIEW_TYPES = {'typed-result', 'table', 'plot-2d', 'geometry-3d', 'report'}
RUN_ID = re.compile(r'[0-9a-f]{32}\Z')
HASH = re.compile(r'[0-9a-f]{64}\Z')
PATH = re.compile(r'(?:[A-Za-z0-9][A-Za-z0-9._-]*/)*[A-Za-z0-9][A-Za-z0-9._-]*\Z')
ID = re.compile(r'[a-z][a-z0-9-]{0,63}\Z')
RECIPE = re.compile(r'sage\.[a-z0-9.-]{1,60}\Z')


class ManifestError(ValueError):
    def __init__(self, code, message):
        super().__init__(f'{code}: {message}')
        self.code = code


def fail(code, message):
    raise ManifestError(code, message)


def fields(value, names, name):
    if not isinstance(value, dict) or set(value) != set(names):
        fail('invalid-manifest', f'{name} has missing or unknown fields.')


def bounded_int(value, minimum, maximum, name):
    if type(value) is not int or not minimum <= value <= maximum:
        fail('limit-exceeded', f'{name} must be an integer from {minimum} to {maximum}.')


def pattern(value, regex, name):
    if not isinstance(value, str) or not regex.fullmatch(value):
        fail('invalid-manifest', f'{name} has an invalid value.')


def safe_path(value, name):
    if not isinstance(value, str) or len(value) > 240 or not PATH.fullmatch(value):
        fail('unsafe-path', f'{name} must be a safe relative path.')


def validate_manifest(value, expected_run_id=None):
    fields(value, ('schemaVersion', 'kind', 'runId', 'runtimeId', 'recipeId', 'source', 'limits', 'artifacts'), 'manifest')
    if type(value['schemaVersion']) is not int or value['schemaVersion'] != 1:
        fail('unsupported-version', 'Only Sage output manifest version 1 is supported.')
    if value['kind'] != 'sage-output-manifest' or value['runtimeId'] != 'sage-wsl':
        fail('invalid-manifest', 'Sage output identity is invalid.')
    pattern(value['runId'], RUN_ID, 'runId')
    if expected_run_id is not None and value['runId'] != expected_run_id:
        fail('source-mismatch', 'Manifest run ID differs from the managed run.')
    pattern(value['recipeId'], RECIPE, 'recipeId')
    source = value['source']
    fields(source, ('requestPath', 'requestSha256', 'resultPath', 'resultSha256'), 'source')
    for key in ('requestPath', 'resultPath'):
        safe_path(source[key], f'source.{key}')
    for key in ('requestSha256', 'resultSha256'):
        pattern(source[key], HASH, f'source.{key}')
    if source['requestPath'] == source['resultPath']:
        fail('source-mismatch', 'Request and result paths must differ.')
    fields(value['limits'], LIMITS, 'limits')
    if any(type(value['limits'][key]) is not int or value['limits'][key] != bound for key, bound in LIMITS.items()):
        fail('limit-exceeded', 'Manifest limits must match version 1.')
    artifacts = value['artifacts']
    if not isinstance(artifacts, list) or not 1 <= len(artifacts) <= LIMITS['maxArtifacts']:
        fail('limit-exceeded', 'Manifest must list 1 to 16 artifacts.')
    ids, paths, total_bytes, source_result = set(), set(), 0, False
    for index, artifact in enumerate(artifacts):
        fields(artifact, ('id', 'path', 'mediaType', 'viewType', 'schemaVersion', 'bytes', 'rowCount', 'itemCount', 'sha256', 'preview'), f'artifact {index}')
        pattern(artifact['id'], ID, 'artifact.id')
        safe_path(artifact['path'], 'artifact.path')
        if artifact['id'] in ids or artifact['path'] in paths:
            fail('duplicate-artifact', 'Artifact IDs and paths must be unique.')
        ids.add(artifact['id']); paths.add(artifact['path'])
        if (not isinstance(artifact['mediaType'], str) or artifact['mediaType'] not in MEDIA_TYPES
                or not isinstance(artifact['viewType'], str) or artifact['viewType'] not in VIEW_TYPES):
            fail('invalid-manifest', 'Artifact media or view type is unsupported.')
        bounded_int(artifact['schemaVersion'], 1, 16, 'artifact.schemaVersion')
        bounded_int(artifact['bytes'], 1, LIMITS['maxArtifactBytes'], 'artifact.bytes')
        bounded_int(artifact['rowCount'], 0, LIMITS['maxRowsPerArtifact'], 'artifact.rowCount')
        bounded_int(artifact['itemCount'], 0, LIMITS['maxItemsPerArtifact'], 'artifact.itemCount')
        pattern(artifact['sha256'], HASH, 'artifact.sha256')
        fields(artifact['preview'], ('mode', 'pageSize'), 'preview')
        if artifact['preview']['mode'] not in ('inline', 'paged'):
            fail('invalid-manifest', 'Preview mode is unsupported.')
        bounded_int(artifact['preview']['pageSize'], 1, LIMITS['maxPreviewItems'], 'preview.pageSize')
        if artifact['preview']['mode'] == 'inline' and artifact['itemCount'] > artifact['preview']['pageSize']:
            fail('limit-exceeded', 'Inline preview cannot exceed its page size.')
        total_bytes += artifact['bytes']
        if artifact['path'] == source['resultPath']:
            if artifact['viewType'] != 'typed-result' or artifact['sha256'] != source['resultSha256']:
                fail('source-mismatch', 'Typed result artifact must match the source result hash.')
            source_result = True
    if not source_result:
        fail('source-mismatch', 'Manifest must register the source typed result.')
    if total_bytes > LIMITS['maxRunBytes']:
        fail('limit-exceeded', 'Declared artifacts exceed the run byte limit.')
    return value
