export const sageOutputLimits = {
  maxArtifacts: 16, maxArtifactBytes: 16_777_216, maxRunBytes: 67_108_864,
  maxRowsPerArtifact: 100_000, maxItemsPerArtifact: 100_000, maxPreviewItems: 100
} as const

export type SageOutputArtifact = {
  id: string; path: string; mediaType: 'application/json' | 'text/csv' | 'text/tab-separated-values' | 'image/svg+xml'
  viewType: 'typed-result' | 'table' | 'plot-2d' | 'geometry-3d' | 'report'
  schemaVersion: number; bytes: number; rowCount: number; itemCount: number; sha256: string
  preview: { mode: 'inline' | 'paged'; pageSize: number }
}
export type SageOutputManifest = {
  schemaVersion: 1; kind: 'sage-output-manifest'; runId: string; runtimeId: 'sage-wsl'; recipeId: string
  source: { requestPath: string; requestSha256: string; resultPath: string; resultSha256: string }
  limits: typeof sageOutputLimits; artifacts: SageOutputArtifact[]
}

export class SageOutputManifestError extends Error {
  readonly code: string
  constructor(code: string, message: string) { super(`${code}: ${message}`); this.code = code }
}

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const fail = (code: string, message: string): never => { throw new SageOutputManifestError(code, message) }
function fields(value: unknown, names: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!object(value) || Object.keys(value).length !== names.length || names.some(name => !(name in value)))
    fail('invalid-manifest', `${label} has missing or unknown fields.`)
}
function pattern(value: unknown, expression: RegExp, label: string): asserts value is string {
  if (typeof value !== 'string' || value.trim() !== value || !expression.test(value)) fail('invalid-manifest', `${label} has an invalid value.`)
}
function safePath(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || value.length > 240 || value.trim() !== value || !/^(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value))
    fail('unsafe-path', `${label} must be a safe relative path.`)
}
function bounded(value: unknown, minimum: number, maximum: number, label: string): asserts value is number {
  if (!Number.isInteger(value) || (value as number) < minimum || (value as number) > maximum)
    fail('limit-exceeded', `${label} must be an integer from ${minimum} to ${maximum}.`)
}

export function parseSageOutputManifest(value: unknown, expectedRunId?: string): SageOutputManifest {
  fields(value, ['schemaVersion', 'kind', 'runId', 'runtimeId', 'recipeId', 'source', 'limits', 'artifacts'], 'manifest')
  if (value.schemaVersion !== 1) fail('unsupported-version', 'Only Sage output manifest version 1 is supported.')
  if (value.kind !== 'sage-output-manifest' || value.runtimeId !== 'sage-wsl') fail('invalid-manifest', 'Sage output identity is invalid.')
  pattern(value.runId, /^[0-9a-f]{32}$/, 'runId')
  if (expectedRunId !== undefined && value.runId !== expectedRunId) fail('source-mismatch', 'Manifest run ID differs from the managed run.')
  pattern(value.recipeId, /^sage\.[a-z0-9.-]{1,60}$/, 'recipeId')
  const source = value.source
  fields(source, ['requestPath', 'requestSha256', 'resultPath', 'resultSha256'], 'source')
  safePath(source.requestPath, 'source.requestPath'); safePath(source.resultPath, 'source.resultPath')
  pattern(source.requestSha256, /^[0-9a-f]{64}$/, 'source.requestSha256')
  pattern(source.resultSha256, /^[0-9a-f]{64}$/, 'source.resultSha256')
  if (source.requestPath === source.resultPath) fail('source-mismatch', 'Request and result paths must differ.')
  const limits = value.limits
  fields(limits, Object.keys(sageOutputLimits), 'limits')
  for (const [key, bound] of Object.entries(sageOutputLimits))
    if (limits[key] !== bound) fail('limit-exceeded', 'Manifest limits must match version 1.')
  const artifacts = value.artifacts
  if (!Array.isArray(artifacts) || artifacts.length < 1 || artifacts.length > sageOutputLimits.maxArtifacts)
    fail('limit-exceeded', 'Manifest must list 1 to 16 artifacts.')
  const ids = new Set<string>(), paths = new Set<string>()
  let totalBytes = 0, sourceResult = false
  const mediaTypes = ['application/json', 'text/csv', 'text/tab-separated-values', 'image/svg+xml']
  const viewTypes = ['typed-result', 'table', 'plot-2d', 'geometry-3d', 'report']
  for (const [index, artifact] of (artifacts as unknown[]).entries()) {
    fields(artifact, ['id', 'path', 'mediaType', 'viewType', 'schemaVersion', 'bytes', 'rowCount', 'itemCount', 'sha256', 'preview'], `artifact ${index}`)
    pattern(artifact.id, /^[a-z][a-z0-9-]{0,63}$/, 'artifact.id')
    safePath(artifact.path, 'artifact.path')
    if (ids.has(artifact.id) || paths.has(artifact.path)) fail('duplicate-artifact', 'Artifact IDs and paths must be unique.')
    ids.add(artifact.id); paths.add(artifact.path)
    if (!mediaTypes.includes(artifact.mediaType as string) || !viewTypes.includes(artifact.viewType as string))
      fail('invalid-manifest', 'Artifact media or view type is unsupported.')
    bounded(artifact.schemaVersion, 1, 16, 'artifact.schemaVersion')
    bounded(artifact.bytes, 1, sageOutputLimits.maxArtifactBytes, 'artifact.bytes')
    bounded(artifact.rowCount, 0, sageOutputLimits.maxRowsPerArtifact, 'artifact.rowCount')
    bounded(artifact.itemCount, 0, sageOutputLimits.maxItemsPerArtifact, 'artifact.itemCount')
    pattern(artifact.sha256, /^[0-9a-f]{64}$/, 'artifact.sha256')
    const preview = artifact.preview
    fields(preview, ['mode', 'pageSize'], 'preview')
    if (preview.mode !== 'inline' && preview.mode !== 'paged') fail('invalid-manifest', 'Preview mode is unsupported.')
    bounded(preview.pageSize, 1, sageOutputLimits.maxPreviewItems, 'preview.pageSize')
    if (preview.mode === 'inline' && artifact.itemCount > preview.pageSize)
      fail('limit-exceeded', 'Inline preview cannot exceed its page size.')
    totalBytes += artifact.bytes
    if (artifact.path === source.resultPath) {
      if (artifact.viewType !== 'typed-result' || artifact.sha256 !== source.resultSha256)
        fail('source-mismatch', 'Typed result artifact must match the source result hash.')
      sourceResult = true
    }
  }
  if (!sourceResult) fail('source-mismatch', 'Manifest must register the source typed result.')
  if (totalBytes > sageOutputLimits.maxRunBytes) fail('limit-exceeded', 'Declared artifacts exceed the run byte limit.')
  return value as SageOutputManifest
}
