import { parseSageParameters } from '../../../../contracts/sage_exact_v1/contract.ts'
import type { SageOperation, SageParameters } from '../../../../contracts/sage_exact_v1/contract.ts'

export type ResolvedSagePrompt = { operation: SageOperation; parameters: SageParameters; description: string }

export const sagePromptExamples = [
  'add 1/3 1/6',
  'factor -1, 0, 1',
  'solve 2,1; 1,1 | 5,3',
  'field 2'
] as const

export const sageOutputShapes: Record<SageOperation, string> = {
  'rational.add': 'Exact left, right, and sum',
  'polynomial.factor': 'Exact coefficients, unit, factors, and reconstruction check',
  'matrix.solve': 'Exact matrix, right-hand side, unique solution, and check',
  'number-field.quadratic.inspect': 'Fixed Q(√2) field data and splitting of 2, 3, 7'
}

const integer = '-?(?:0|[1-9][0-9]{0,17})'
const rationalPattern = new RegExp(`^(${integer})(?:/(${integer}))?$`)
const rationalToken = `${integer}(?:/${integer})?`
const infixAddition = new RegExp(`^(?:what is\\s+)?(${rationalToken})\\s*\\+\\s*(${rationalToken})\\??$`, 'i')
const spokenAddition = new RegExp(`^sum of\\s+(${rationalToken})\\s+and\\s+(${rationalToken})\\??$`, 'i')

function exact(token: string) {
  const match = rationalPattern.exec(token.trim())
  if (!match) throw new Error('invalid-exact-value: use a bounded integer or fraction such as -3/4.')
  const denominator = match[2] ?? '1'
  if (BigInt(denominator) === 0n) throw new Error('zero-denominator: denominator must be nonzero.')
  return { numerator: match[1], denominator }
}

function list(text: string) {
  const values = text.split(/[\s,]+/).filter(Boolean)
  if (!values.length) throw new Error('invalid-shape: enter bounded exact values.')
  return values.map(exact)
}

export function resolveSagePrompt(input: string): ResolvedSagePrompt {
  let text = input.trim().replace(/\s+/g, ' ')
  if (text.length === 0) throw new Error('empty-prompt: choose an example or enter a Sage command.')
  if (text.length > 512) throw new Error('prompt-too-large: commands are limited to 512 characters.')
  const addition = infixAddition.exec(text) ?? spokenAddition.exec(text)
  if (addition) text = `add ${addition[1]} ${addition[2]}`
  const space = text.indexOf(' ')
  const command = (space < 0 ? text : text.slice(0, space)).toLowerCase()
  const argument = space < 0 ? '' : text.slice(space + 1).trim()
  let operation: SageOperation
  let parameters: unknown
  let description: string
  if (command === 'add') {
    const parts = argument.split(/\s+(?:and|\+)\s+|\s+/i).filter(Boolean)
    if (parts.length !== 2) throw new Error('invalid-shape: use add 1/3 1/6.')
    operation = 'rational.add'
    parameters = { left: exact(parts[0]), right: exact(parts[1]) }
    description = 'Add two exact rational values.'
  } else if (command === 'factor') {
    const coefficients = /^x\^2\s*-\s*1$/i.test(argument) ? [exact('-1'), exact('0'), exact('1')] : list(argument)
    operation = 'polynomial.factor'
    parameters = { coefficients }
    description = 'Factor a polynomial over the rationals. Coefficients run from constant to leading term.'
  } else if (command === 'solve') {
    const parts = argument.split('|')
    if (parts.length !== 2) throw new Error('invalid-shape: use solve 2,1; 1,1 | 5,3.')
    operation = 'matrix.solve'
    parameters = { matrix: parts[0].split(';').map(list), rhs: list(parts[1]) }
    description = 'Solve a square rational linear system.'
  } else if (command === 'field') {
    if (argument !== '2') throw new Error('unsupported-fixture: the pinned field command accepts only field 2.')
    operation = 'number-field.quadratic.inspect'
    parameters = { radicand: '2', primes: ['2', '3', '7'] }
    description = 'Inspect the pinned Q(√2) field and primes 2, 3, 7.'
  } else {
    throw new Error('unsupported-command: use add, factor, solve, or field. Type help for examples.')
  }
  return { operation, parameters: parseSageParameters(operation, parameters), description }
}
