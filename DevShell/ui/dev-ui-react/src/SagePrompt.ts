import { parseSageParameters } from '../../../../contracts/sage_exact_v1/contract.ts'
import type { SageOperation, SageParameters } from '../../../../contracts/sage_exact_v1/contract.ts'

export type ResolvedSagePrompt =
  | { operation: SageOperation; parameters: SageParameters; description: string; normalizedCommand: string }
  | { operation: 'surface.sample'; parameters: { fixture: 'paraboloid'; gridSize: 9 }; description: string; normalizedCommand: string }

export const sagePromptExamples = [
  'add 1/3 1/6',
  'factor -1, 0, 1',
  'solve 2,1; 1,1 | 5,3',
  'field 2',
  'surface paraboloid'
] as const

export { sageCommandCatalog } from './SageCommandCatalog.ts'

export const sageOutputShapes: Record<SageOperation | 'surface.sample', string> = {
  'rational.add': 'Exact left, right, and sum',
  'polynomial.factor': 'Exact coefficients, unit, factors, and reconstruction check',
  'matrix.solve': 'Exact matrix, right-hand side, unique solution, and check',
  'number-field.quadratic.inspect': 'Fixed Q(√2) field data and splitting of 2, 3, 7',
  'surface.sample': '81 exact Sage vertices and 128 triangles for z = x² + y², plus a verified 3D view'
}

const integer = '-?(?:0|[1-9][0-9]{0,17})'
const rationalPattern = new RegExp(`^(${integer})(?:/(${integer}))?$`)
const rationalToken = `${integer}(?:/${integer})?`
const infixAddition = new RegExp(`^(?:what is\\s+)?(${rationalToken})\\s*\\+\\s*(${rationalToken})\\??$`, 'i')
const infixSubtraction = new RegExp(`^(?:what is\\s+)?(${rationalToken})\\s*[-−]\\s*(${rationalToken})\\??$`, 'i')
const spokenAddition = new RegExp(`^sum of\\s+(${rationalToken})\\s+and\\s+(${rationalToken})\\??$`, 'i')
const spokenSubtraction = new RegExp(`^difference between\\s+(${rationalToken})\\s+and\\s+(${rationalToken})\\??$`, 'i')
const subtractFrom = new RegExp(`^subtract\\s+(${rationalToken})\\s+from\\s+(${rationalToken})\\??$`, 'i')
const spokenMinus = new RegExp(`^(${rationalToken})\\s+minus\\s+(${rationalToken})\\??$`, 'i')
const functionAddition = new RegExp(`^(?:add|sum|plus|rational\\.add)\\(\\s*(${rationalToken})\\s*,\\s*(${rationalToken})\\s*\\)$`, 'i')
const matrixFunction = /^(?:solve|matrix\.solve|mldivide|linsolve|leftdivide)\(\s*(\[[^\]]+\])\s*,\s*(\[[^\]]+\])\s*\)$/i
const matrixDivision = /^(\[[^\]]+\])\s*\\\s*(\[[^\]]+\])$/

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
  const prompted = lines.filter(line => /^(?:sage>|sage:|>>>|>>)/i.test(line))
  if (prompted.length > 0) {
    if (lines.length !== 1) throw new Error('multiple-commands: paste and run one Sage command at a time.')
    text = lines[0].replace(/^(?:sage>|sage:|>>>|>>)\s*/i, '')
  } else {
    const starts = lines.filter(line => /^(?:add|sum|plus|rational\.add|subtract|difference|factor|polyfactor|factorpoly|polynomial\.factor|solve|matrix\.solve|mldivide|linsolve|leftdivide|field|quadratic|number-field\.quadratic\.inspect|surface|surface\.sample|surf|plot3d|meshgrid|view3d|mesh)\b/i.test(line))
    if (starts.length > 1) throw new Error('multiple-commands: paste and run one Sage command at a time.')
    text = lines.join(' ')
  }
  return text.replace(/\s+/g, ' ').replace(/;\s*$/, '').trim()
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

type ExactValue = { numerator: string; denominator: string }
function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left
  let b = right < 0n ? -right : right
  while (b !== 0n) { const next = a % b; a = b; b = next }
  return a || 1n
}
function addExact(left: ExactValue, right: ExactValue): ExactValue {
  const numerator = BigInt(left.numerator) * BigInt(right.denominator) + BigInt(right.numerator) * BigInt(left.denominator)
  const denominator = BigInt(left.denominator) * BigInt(right.denominator)
  const divisor = gcd(numerator, denominator)
  return { numerator: String(numerator / divisor), denominator: String(denominator / divisor) }
}
function polynomial(expression: string): ExactValue[] {
  const compact = expression.replace(/\s+/g, '').replace(/−/g, '-')
  const terms = compact.match(/[+-]?[^+-]+/g)
  if (!terms || terms.join('') !== compact) throw new Error('invalid-polynomial: use bounded terms such as x^3 - 6*x^2 + 11*x - 6.')
  const coefficients = Array.from({ length: 7 }, () => ({ numerator: '0', denominator: '1' }))
  for (const term of terms) {
    const sign = term.startsWith('-') ? '-' : ''
    const body = term.replace(/^[+-]/, '')
    const monomial = /^(?:(\d+(?:\/\d+)?)\*?)?x(?:\^([1-6]))?$/i.exec(body)
    const degree = monomial ? Number(monomial[2] ?? '1') : 0
    if (!monomial && /[x^*]/i.test(body)) throw new Error('invalid-polynomial: only rational coefficients and powers x through x^6 are supported.')
    const coefficient = exact(sign + (monomial ? monomial[1] ?? '1' : body))
    coefficients[degree] = addExact(coefficients[degree], coefficient)
  }
  let degree = 6
  while (degree > 0 && coefficients[degree].numerator === '0') degree--
  return coefficients.slice(0, degree + 1)
}

export function resolveSagePrompt(input: string): ResolvedSagePrompt {
  let text = normalizedPaste(input)
  if (text.length === 0) throw new Error('empty-prompt: choose an example or enter a Sage command.')
  let subtraction = false
  const addition = infixAddition.exec(text) ?? spokenAddition.exec(text) ?? functionAddition.exec(text)
  if (addition) text = `add ${addition[1]} ${addition[2]}`
  const difference = infixSubtraction.exec(text) ?? spokenSubtraction.exec(text) ?? spokenMinus.exec(text)
  const from = subtractFrom.exec(text)
  if (difference || from) {
    const left = from ? from[2] : difference![1]
    const right = from ? from[1] : difference![2]
    text = `add ${left} ${String(-BigInt(exact(right).numerator))}/${exact(right).denominator}`
    subtraction = true
  }
  const factorFunction = /^(?:factor|polyfactor|factorpoly|polynomial\.factor)\((.*)\)$/i.exec(text)
  if (factorFunction) text = `factor ${factorFunction[1]}`
  text = text.replace(/^factor\s+(?:(?:polynomial|over\s+QQ)\s*:\s*|polynomial\s+|over\s+QQ\s+)/i, 'factor ')
  const matrixCall = matrixFunction.exec(text) ?? matrixDivision.exec(text)
  if (matrixCall) text = `solve ${matrixCall[1]} | ${matrixCall[2]}`
  const fieldFunction = /^(?:field|quadratic)\(\s*([^()]*)\s*\)$/i.exec(text)
  if (fieldFunction) text = `field ${fieldFunction[1].trim()}`
  if (/^(?:field|quadratic)\s+(?:radicand\s*:\s*)?Q\((?:sqrt\(2\)|√2)\)$/i.test(text)
    || /^(?:field|quadratic)\s+radicand\s*:\s*2$/i.test(text)
    || /^split\s+2\s*,\s*3\s*,\s*7\s+in\s+Q\((?:sqrt\(2\)|√2)\)$/i.test(text)) text = 'field 2'
  if (/^(?:field|quadratic)\s+2\s+primes\s+2\s*,\s*3\s*,\s*7$/i.test(text)) text = 'field 2'
  const surfaceFunction = /^(?:surface|surf|plot3d|meshgrid|view3d|mesh)\(\s*([^()]*)\s*\)$/i.exec(text)
  if (surfaceFunction) {
    if (surfaceFunction[1].trim().toLowerCase() !== 'paraboloid')
      throw new Error('unsupported-fixture: surface calls accept only the pinned paraboloid name.')
    text = 'surface paraboloid'
  }
  if (/^(?:surface|surf|plot3d|view3d|mesh)(?:\s+)?(?:z\s*=\s*)?x\^2\s*\+\s*y\^2$/i.test(text)
    || /^sample\s+(?:surface\s+)?paraboloid$/i.test(text)
    || /^plot\s+surface\s+paraboloid$/i.test(text)
    || /^3d\s+paraboloid$/i.test(text)) text = 'surface paraboloid'
  if (/^surface\s+paraboloid\s+(?:grid\s*9|x\s*=\s*-2\.\.2\s+y\s*=\s*-2\.\.2\s+step\s*=\s*1\/2)$/i.test(text)) text = 'surface paraboloid'
  if (/^inspect\s+Q\((?:sqrt\(2\)|√2)\)$/i.test(text)) text = 'field 2'
  if (/^Q\((?:sqrt\(2\)|√2)\)$/i.test(text)) text = 'field 2'
  const space = text.indexOf(' ')
  const command = (space < 0 ? text : text.slice(0, space)).toLowerCase().replace(/:$/, '')
  const argument = space < 0 ? '' : text.slice(space + 1).trim()
  let operation: SageOperation | 'surface.sample'
  let parameters: unknown
  let description: string
  if (['add', 'sum', 'plus', 'rational.add'].includes(command)) {
    const values = argument.replace(/^:\s*/, '').replace(/^\[/, '').replace(/\]$/, '')
    const parts = values.split(/\s+(?:and|\+)\s+|[\s,]+/i).filter(Boolean)
    if (parts.length !== 2) throw new Error('invalid-shape: use add 1/3 1/6.')
    operation = 'rational.add'
    parameters = { left: exact(parts[0]), right: exact(parts[1]) }
    description = subtraction ? 'Subtract exact rational values through a signed addition request.' : 'Add two exact rational values.'
  } else if (['factor', 'polyfactor', 'factorpoly', 'polynomial.factor'].includes(command)) {
    const values = argument.replace(/^(?:(?:coefficients|coeffs)(?:\s+ascending)?|from\s+coefficients)\s*:\s*/i, '').trim()
    const unwrapped = values.startsWith('[') && values.endsWith(']') ? values.slice(1, -1) : values
    const coefficients = /x/i.test(unwrapped) ? polynomial(unwrapped) : list(unwrapped)
    operation = 'polynomial.factor'
    parameters = { coefficients }
    description = 'Factor a polynomial over the rationals. Coefficients run from constant to leading term.'
  } else if (['solve', 'matrix.solve', 'linsolve', 'mldivide', 'leftdivide'].includes(command)) {
    const parts = argument.split('|')
    if (parts.length !== 2) throw new Error('invalid-shape: use solve 2,1; 1,1 | 5,3.')
    const matrixText = parts[0].trim().replace(/^(?:matrix|A)\s*:\s*/i, '').replace(/^\[/, '').replace(/\]$/, '')
    const rhsText = parts[1].trim().replace(/^(?:rhs|b)\s*:\s*/i, '').replace(/^\[/, '').replace(/\]$/, '')
    operation = 'matrix.solve'
    parameters = { matrix: matrixText.split(';').map(list), rhs: list(rhsText.replace(/;/g, ',')) }
    description = 'Solve a square rational linear system.'
  } else if (['field', 'quadratic', 'number-field.quadratic.inspect'].includes(command)) {
    if (argument !== '2') throw new Error('unsupported-fixture: the pinned field command accepts only field 2.')
    operation = 'number-field.quadratic.inspect'
    parameters = { radicand: '2', primes: ['2', '3', '7'] }
    description = 'Inspect the pinned Q(√2) field and primes 2, 3, 7.'
  } else if (['surface', 'surface.sample', 'surf', 'plot3d', 'meshgrid', 'view3d', 'mesh'].includes(command)) {
    if (argument !== 'paraboloid') throw new Error('unsupported-fixture: use surface paraboloid for the fixed 9×9 Sage surface.')
    operation = 'surface.sample'
    parameters = { fixture: 'paraboloid', gridSize: 9 }
    description = 'Sample z = x² + y² on a fixed 9×9 rational grid in Sage.'
  } else {
    throw new Error('unsupported-command: use add, factor, solve, field, or surface. Type help for examples.')
  }
  if (operation === 'surface.sample') return { operation, parameters: parameters as { fixture: 'paraboloid'; gridSize: 9 }, description, normalizedCommand: text }
  return { operation, parameters: parseSageParameters(operation, parameters), description, normalizedCommand: text }
}
