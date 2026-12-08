import assert from 'node:assert/strict'
import { resolveSagePrompt, sageCommandCatalog, sagePromptExamples } from '../DevShell/ui/dev-ui-react/src/SagePrompt.ts'
import { sageCommandTree } from '../DevShell/ui/dev-ui-react/src/SageCommandCatalog.ts'

const cases = [
  ['add 1/3 1/6', 'rational.add', { left: { numerator: '1', denominator: '3' }, right: { numerator: '1', denominator: '6' } }],
  ['add -2/3 and 5/7', 'rational.add', { left: { numerator: '-2', denominator: '3' }, right: { numerator: '5', denominator: '7' } }],
  ['what is 1/3 + 1/6?', 'rational.add', { left: { numerator: '1', denominator: '3' }, right: { numerator: '1', denominator: '6' } }],
  ['sum of 1/3 and 1/6', 'rational.add', { left: { numerator: '1', denominator: '3' }, right: { numerator: '1', denominator: '6' } }],
  ['factor -1, 0, 1', 'polynomial.factor', { coefficients: [{ numerator: '-1', denominator: '1' }, { numerator: '0', denominator: '1' }, { numerator: '1', denominator: '1' }] }],
  ['factor x^2 - 1', 'polynomial.factor', { coefficients: [{ numerator: '-1', denominator: '1' }, { numerator: '0', denominator: '1' }, { numerator: '1', denominator: '1' }] }],
  ['solve 2,1; 1,1 | 5,3', 'matrix.solve', { matrix: [[{ numerator: '2', denominator: '1' }, { numerator: '1', denominator: '1' }], [{ numerator: '1', denominator: '1' }, { numerator: '1', denominator: '1' }]], rhs: [{ numerator: '5', denominator: '1' }, { numerator: '3', denominator: '1' }] }],
  ['field 2', 'number-field.quadratic.inspect', { radicand: '2', primes: ['2', '3', '7'] }],
  ['sage> add(1/3, 1/6)', 'rational.add', { left: { numerator: '1', denominator: '3' }, right: { numerator: '1', denominator: '6' } }],
  ['```sage\n>>> factor(x^2 - 1)\n```', 'polynomial.factor', { coefficients: [{ numerator: '-1', denominator: '1' }, { numerator: '0', denominator: '1' }, { numerator: '1', denominator: '1' }] }],
  ['solve [2,1;\n1,1] | [5,3]', 'matrix.solve', { matrix: [[{ numerator: '2', denominator: '1' }, { numerator: '1', denominator: '1' }], [{ numerator: '1', denominator: '1' }, { numerator: '1', denominator: '1' }]], rhs: [{ numerator: '5', denominator: '1' }, { numerator: '3', denominator: '1' }] }],
  ['factor x^3 - 6*x^2 + 11*x - 6', 'polynomial.factor', { coefficients: [{ numerator: '-6', denominator: '1' }, { numerator: '11', denominator: '1' }, { numerator: '-6', denominator: '1' }, { numerator: '1', denominator: '1' }] }],
  ['factor 1/2*x^2 - 1/2', 'polynomial.factor', { coefficients: [{ numerator: '-1', denominator: '2' }, { numerator: '0', denominator: '1' }, { numerator: '1', denominator: '2' }] }],
  ['>> [2 1;1 1]\\[5;3];', 'matrix.solve', { matrix: [[{ numerator: '2', denominator: '1' }, { numerator: '1', denominator: '1' }], [{ numerator: '1', denominator: '1' }, { numerator: '1', denominator: '1' }]], rhs: [{ numerator: '5', denominator: '1' }, { numerator: '3', denominator: '1' }] }],
  ['Q(√2)', 'number-field.quadratic.inspect', { radicand: '2', primes: ['2', '3', '7'] }],
  ['>> surf(paraboloid);', 'surface.sample', { fixture: 'paraboloid', gridSize: 9 }],
  ['subtract 1/3 from 1', 'rational.add', { left: { numerator: '1', denominator: '1' }, right: { numerator: '-1', denominator: '3' } }],
  ['5/4 - -1/4', 'rational.add', { left: { numerator: '5', denominator: '4' }, right: { numerator: '1', denominator: '4' } }],
  ['factor coefficients ascending: -1, 0, 1', 'polynomial.factor', { coefficients: [{ numerator: '-1', denominator: '1' }, { numerator: '0', denominator: '1' }, { numerator: '1', denominator: '1' }] }],
  ['solve A: [2 1;1 1] | b: [5;3]', 'matrix.solve', { matrix: [[{ numerator: '2', denominator: '1' }, { numerator: '1', denominator: '1' }], [{ numerator: '1', denominator: '1' }, { numerator: '1', denominator: '1' }]], rhs: [{ numerator: '5', denominator: '1' }, { numerator: '3', denominator: '1' }] }],
  ['split 2,3,7 in Q(√2)', 'number-field.quadratic.inspect', { radicand: '2', primes: ['2', '3', '7'] }],
  ['surface z=x^2+y^2', 'surface.sample', { fixture: 'paraboloid', gridSize: 9 }]
]
for (const [command, operation, parameters] of cases) {
  const resolved = resolveSagePrompt(command)
  assert.equal(resolved.operation, operation)
  assert.deepEqual(resolved.parameters, parameters)
}
const operationByGroup = Object.fromEntries(sageCommandTree.map(node => [node.group, node.operation]))
assert.equal(new Set(sageCommandCatalog.map(item => item.command)).size, sageCommandCatalog.length, 'Commands must be unique')
assert.equal(new Set(sageCommandTree.map(node => node.group)).size, sageCommandTree.length, 'Tree groups must be unique')
for (const node of sageCommandTree) {
  assert.ok(sageCommandCatalog.some(item => item.group === node.group), node.group)
  assert.equal(new Set(node.families.map(family => family.label)).size, node.families.length, node.group)
  for (const family of node.families) {
    assert.ok(sageCommandCatalog.some(item => item.group === node.group && item.family === family.label), node.group + ' / ' + family.label)
  }
}
for (const command of sagePromptExamples) assert.ok(sageCommandCatalog.some(item => item.command === command), command)
for (const item of sageCommandCatalog) {
  assert.ok(sageCommandTree.find(node => node.group === item.group)?.families.some(family => family.label === item.family), item.command)
  let resolved
  try { resolved = resolveSagePrompt(item.command) }
  catch (error) { throw new Error(`Catalog command failed: ${item.command}`, { cause: error }) }
  assert.equal(resolved.operation, operationByGroup[item.group], item.command)
}

for (const [command, code] of [
  ['add 1/0 1', 'zero-denominator'],
  ['factor 1', 'invalid-shape'],
  ['factor 1,0', 'invalid-polynomial'],
  ['solve 1,2; 3 | 4,5', 'invalid-shape'],
  ['field 3', 'unsupported-fixture'],
  ['field(3)', 'unsupported-fixture'],
  ['python import os', 'unsupported-command'],
  ['add 1 2; __import__("os")', 'invalid-shape'],
  ['add ' + '1'.repeat(4097), 'prompt-too-large'],
  ['sage> add 1 2\nsage> factor x^2 - 1', 'multiple-commands'],
  ['sage> add 1 2\n3', 'multiple-commands'],
  ['```sage\nadd 1 2\n```\nmore', 'invalid-paste'],
  ['factor x^7 + 1', 'invalid-polynomial'],
  ['factor sin(x)', 'invalid-polynomial'],
  ['mldivide(A,b)', 'unsupported-command'],
  ['F = factor(x^2-1)', 'unsupported-command'],
  ['surf(x^2+y^2)', 'unsupported-fixture'],
  ['surface z=x^2+y^3', 'unsupported-fixture'],
  ['surface paraboloid grid 17', 'unsupported-fixture'],
  ['field 2 primes 2,3,11', 'unsupported-fixture'],
  ['subtract 1/0 from 1', 'zero-denominator'],
  ['leftdivide(A,b)', 'unsupported-command']
]) {
  assert.throws(() => resolveSagePrompt(command), error => error.message.startsWith(code + ':'), command)
}
console.log(`PASS: ${cases.length} Sage prompt resolutions, ${sageCommandCatalog.length} catalog commands, and 22 typed rejections`)
