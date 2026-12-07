import { parseSageParameters } from '../../../../contracts/sage_exact_v1/contract.ts'
import type { SageOperation, SageParameters } from '../../../../contracts/sage_exact_v1/contract.ts'

export type ResolvedSagePrompt = { operation: SageOperation; parameters: SageParameters; description: string; normalizedCommand: string }

export const sagePromptExamples = [
  'add 1/3 1/6',
  'factor -1, 0, 1',
  'solve 2,1; 1,1 | 5,3',
  'field 2'
] as const

export const sageCommandCatalog = [
  { group: 'Exact arithmetic', command: '2+2', note: 'Integer addition' },
  { group: 'Exact arithmetic', command: '1/3 + 1/6', note: 'Rational expression' },
  { group: 'Exact arithmetic', command: 'what is 1/3 + 1/6?', note: 'Guided question' },
  { group: 'Exact arithmetic', command: 'add 1/3 1/6', note: 'Two exact values' },
  { group: 'Exact arithmetic', command: 'sum -2/3 5/7', note: 'Signed fractions' },
  { group: 'Exact arithmetic', command: 'plus 7 -2', note: 'Alias' },
  { group: 'Exact arithmetic', command: 'rational.add 1/3 1/6', note: 'Typed operation name' },
  { group: 'Exact arithmetic', command: 'add(1/3, 1/6)', note: 'Function style' },
  { group: 'Polynomials', command: 'factor x^2 - 1', note: 'Pinned expression' },
  { group: 'Polynomials', command: 'factor(x^2 - 1)', note: 'Function style' },
  { group: 'Polynomials', command: 'factor -1, 0, 1', note: 'Constant coefficient first' },
  { group: 'Polynomials', command: 'factor [-1, 0, 1]', note: 'Bracketed coefficients' },
  { group: 'Polynomials', command: 'factor coefficients: -1, 0, 1', note: 'Labeled coefficients' },
  { group: 'Polynomials', command: 'polynomial.factor 2, -3, 1', note: 'Typed operation name' },
  { group: 'Linear systems', command: 'solve 2,1; 1,1 | 5,3', note: 'Two rows and right-hand side' },
  { group: 'Linear systems', command: 'solve [2,1; 1,1] | [5,3]', note: 'Bracketed matrix' },
  { group: 'Linear systems', command: 'matrix.solve 2,1; 1,1 | 5,3', note: 'Typed operation name' },
  { group: 'Linear systems', command: 'solve 1 | 2', note: 'One equation' },
  { group: 'Linear systems', command: 'solve 1/2,0; 0,1/3 | 1,2', note: 'Rational entries' },
  { group: 'Quadratic field', command: 'field 2', note: 'Pinned Q(√2) fixture' },
  { group: 'Quadratic field', command: 'field(2)', note: 'Function style' },
  { group: 'Quadratic field', command: 'quadratic 2', note: 'Alias' },
  { group: 'Quadratic field', command: 'inspect Q(sqrt(2))', note: 'Readable notation' },
  { group: 'Quadratic field', command: 'number-field.quadratic.inspect 2', note: 'Typed operation name' }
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
const functionAddition = new RegExp(`^(?:add|sum|plus|rational\\.add)\\(\\s*(${rationalToken})\\s*,\\s*(${rationalToken})\\s*\\)$`, 'i')

function normalizedPaste(input: string) {
  if (input.length > 4096) throw new Error('prompt-too-large: pasted commands are limited to 4096 characters.')
  let text = input.trim()
  if (text.startsWith('```')) {
    const fenced = /^```(?:sage|text|console)?\s*\n([\s\S]*?)\n```$/i.exec(text)
    if (!fenced) throw new Error('invalid-paste: use one complete command inside a code fence.')
    text = fenced[1].trim()
  }
  if (text.startsWith('`') && text.endsWith('`') && !text.includes('\n')) text = text.slice(1, -1).trim()
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const prompted = lines.filter(line => /^(?:sage>|sage:|>>>)/i.test(line))
  if (prompted.length > 0) {
    if (lines.length !== 1) throw new Error('multiple-commands: paste and run one Sage command at a time.')
    text = lines[0].replace(/^(?:sage>|sage:|>>>)\s*/i, '')
  } else {
    const starts = lines.filter(line => /^(?:add|sum|plus|rational\.add|factor|polynomial\.factor|solve|matrix\.solve|field|quadratic|number-field\.quadratic\.inspect)\b/i.test(line))
    if (starts.length > 1) throw new Error('multiple-commands: paste and run one Sage command at a time.')
    text = lines.join(' ')
  }
  return text.replace(/\s+/g, ' ').trim()
}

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
  let text = normalizedPaste(input)
  if (text.length === 0) throw new Error('empty-prompt: choose an example or enter a Sage command.')
  const addition = infixAddition.exec(text) ?? spokenAddition.exec(text) ?? functionAddition.exec(text)
  if (addition) text = `add ${addition[1]} ${addition[2]}`
  const factorFunction = /^(?:factor|polynomial\.factor)\((.*)\)$/i.exec(text)
  if (factorFunction) text = `factor ${factorFunction[1]}`
  const fieldFunction = /^(?:field|quadratic)\(\s*([^()]*)\s*\)$/i.exec(text)
  if (fieldFunction) text = `field ${fieldFunction[1].trim()}`
  if (/^inspect\s+Q\(sqrt\(2\)\)$/i.test(text)) text = 'field 2'
  const space = text.indexOf(' ')
  const command = (space < 0 ? text : text.slice(0, space)).toLowerCase()
  const argument = space < 0 ? '' : text.slice(space + 1).trim()
  let operation: SageOperation
  let parameters: unknown
  let description: string
  if (['add', 'sum', 'plus', 'rational.add'].includes(command)) {
    const parts = argument.split(/\s+(?:and|\+)\s+|\s+/i).filter(Boolean)
    if (parts.length !== 2) throw new Error('invalid-shape: use add 1/3 1/6.')
    operation = 'rational.add'
    parameters = { left: exact(parts[0]), right: exact(parts[1]) }
    description = 'Add two exact rational values.'
  } else if (['factor', 'polynomial.factor'].includes(command)) {
    const values = argument.replace(/^coefficients\s*:\s*/i, '').trim()
    const unwrapped = values.startsWith('[') && values.endsWith(']') ? values.slice(1, -1) : values
    const coefficients = /^x\^2\s*-\s*1$/i.test(unwrapped) ? [exact('-1'), exact('0'), exact('1')] : list(unwrapped)
    operation = 'polynomial.factor'
    parameters = { coefficients }
    description = 'Factor a polynomial over the rationals. Coefficients run from constant to leading term.'
  } else if (['solve', 'matrix.solve'].includes(command)) {
    const parts = argument.split('|')
    if (parts.length !== 2) throw new Error('invalid-shape: use solve 2,1; 1,1 | 5,3.')
    const matrixText = parts[0].trim().replace(/^\[/, '').replace(/\]$/, '')
    const rhsText = parts[1].trim().replace(/^\[/, '').replace(/\]$/, '')
    operation = 'matrix.solve'
    parameters = { matrix: matrixText.split(';').map(list), rhs: list(rhsText) }
    description = 'Solve a square rational linear system.'
  } else if (['field', 'quadratic', 'number-field.quadratic.inspect'].includes(command)) {
    if (argument !== '2') throw new Error('unsupported-fixture: the pinned field command accepts only field 2.')
    operation = 'number-field.quadratic.inspect'
    parameters = { radicand: '2', primes: ['2', '3', '7'] }
    description = 'Inspect the pinned Q(√2) field and primes 2, 3, 7.'
  } else {
    throw new Error('unsupported-command: use add, factor, solve, or field. Type help for examples.')
  }
  return { operation, parameters: parseSageParameters(operation, parameters), description, normalizedCommand: text }
}
