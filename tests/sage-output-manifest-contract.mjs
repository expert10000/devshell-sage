import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseSageOutputManifest, SageOutputManifestError } from '../contracts/sage_output_v1/contract.ts'

const fixture = JSON.parse(readFileSync(resolve('contracts/sage_output_v1/fixtures/minimal.json'), 'utf8'))
const copy = () => structuredClone(fixture)
const reject = (change, code) => {
  const value = copy()
  change(value)
  assert.throws(() => parseSageOutputManifest(value), error => error instanceof SageOutputManifestError && error.code === code)
}

assert.equal(parseSageOutputManifest(copy(), fixture.runId).artifacts[0].viewType, 'typed-result')
assert.throws(() => parseSageOutputManifest(copy(), 'f'.repeat(32)), error => error.code === 'source-mismatch')
reject(value => { value.schemaVersion = 2 }, 'unsupported-version')
reject(value => { value.artifacts[0].path = '../results.json' }, 'unsafe-path')
reject(value => { value.artifacts[0].path = 'exact/results.json\n' }, 'unsafe-path')
reject(value => { value.artifacts.push(structuredClone(value.artifacts[0])) }, 'duplicate-artifact')
reject(value => { value.artifacts[0].bytes = 16_777_217 }, 'limit-exceeded')
reject(value => { value.artifacts[0].preview.pageSize = 101 }, 'limit-exceeded')
reject(value => { value.artifacts[0].itemCount = 2 }, 'limit-exceeded')
reject(value => { value.artifacts[0].sha256 = 'c'.repeat(64) }, 'source-mismatch')
reject(value => { value.extra = true }, 'invalid-manifest')
reject(value => { value.artifacts[0].mediaType = ['application/json'] }, 'invalid-manifest')
reject(value => {
  value.artifacts[0].bytes = 16_777_216
  for (let index = 1; index < 5; index++) value.artifacts.push({ ...structuredClone(value.artifacts[0]), id: `table-${index}`, path: `tables/${index}.json`, viewType: 'table' })
}, 'limit-exceeded')
console.log('PASS: Sage output manifest TypeScript shape and 12 rejection checks')
