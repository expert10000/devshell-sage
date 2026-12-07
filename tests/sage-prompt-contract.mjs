import assert from 'node:assert/strict'
import { resolveSagePrompt, sageCommandCatalog } from '../DevShell/ui/dev-ui-react/src/SagePrompt.ts'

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
  ['Q(√2)', 'number-field.quadratic.inspect', { radicand: '2', primes: ['2', '3', '7'] }]
]
for (const [command, operation, parameters] of cases) {
  const resolved = resolveSagePrompt(command)
  assert.equal(resolved.operation, operation)
  assert.deepEqual(resolved.parameters, parameters)
}
const operationByGroup = { 'Exact arithmetic': 'rational.add', Polynomials: 'polynomial.factor', 'Linear systems': 'matrix.solve', 'Quadratic field': 'number-field.quadratic.inspect' }
for (const item of sageCommandCatalog) {
  assert.equal(resolveSagePrompt(item.command).operation, operationByGroup[item.group], item.command)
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
  ['F = factor(x^2-1)', 'unsupported-command']
]) {
  assert.throws(() => resolveSagePrompt(command), error => error.message.startsWith(code + ':'), command)
}
console.log(`PASS: ${cases.length} Sage prompt resolutions, ${sageCommandCatalog.length} catalog commands, and 16 typed rejections`)
