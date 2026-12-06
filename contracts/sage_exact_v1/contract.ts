export const sageExactVersion = 1 as const
export const sageOperations = ['rational.add', 'polynomial.factor', 'matrix.solve', 'number-field.quadratic.inspect'] as const
export type SageOperation = typeof sageOperations[number]
export type Rational = { numerator: string; denominator: string }
export type SageParameters =
  | { left: Rational; right: Rational }
  | { coefficients: Rational[] }
  | { matrix: Rational[][]; rhs: Rational[] }
  | { radicand: string; primes: [string, string, string] }
export type SageRequest = {
  schemaVersion: 1; runId: string; runtimeId: 'sage-wsl'; recipeId: 'sage.exact.v1'
  operation: SageOperation; parameters: SageParameters; workingDirectory: string
}
export type SageResult = {
  schemaVersion: 1; runId: string; runtimeId: 'sage-wsl'; recipeId: 'sage.exact.v1'
  operation: SageOperation; state: 'succeeded' | 'failed' | 'timed-out' | 'cancelled'
  exitCode: number | null; result: Record<string, unknown> | null
  diagnostics: { code: string; message: string }[]; artifacts: []
}

const integer = /^-?(?:0|[1-9][0-9]{0,17})$/
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const fields = (value: unknown, names: string[]): value is Record<string, unknown> =>
  object(value) && Object.keys(value).sort().join('|') === [...names].sort().join('|')
const exactInteger = (value: unknown): value is string => typeof value === 'string' && integer.test(value)

function rational(value: unknown): asserts value is Rational {
  if (!fields(value, ['numerator', 'denominator']) || !exactInteger(value.numerator) || !exactInteger(value.denominator))
    throw new Error('invalid-exact-value: expected bounded rational strings.')
  if (BigInt(value.denominator) === 0n) throw new Error('zero-denominator: denominator must be nonzero.')
}

function rationalArray(value: unknown, min: number, max: number): asserts value is Rational[] {
  if (!Array.isArray(value) || value.length < min || value.length > max)
    throw new Error('invalid-shape: exact array length is out of bounds.')
  value.forEach(rational)
}

export function parseSageParameters(operation: SageOperation, value: unknown): SageParameters {
  if (operation === 'rational.add') {
    if (!fields(value, ['left', 'right'])) throw new Error('invalid-parameters: expected left and right.')
    rational(value.left); rational(value.right)
  } else if (operation === 'polynomial.factor') {
    if (!fields(value, ['coefficients'])) throw new Error('invalid-parameters: expected coefficients.')
    rationalArray(value.coefficients, 2, 7)
    if (BigInt(value.coefficients[value.coefficients.length - 1].numerator) === 0n)
      throw new Error('invalid-polynomial: leading coefficient must be nonzero.')
  } else if (operation === 'matrix.solve') {
    if (!fields(value, ['matrix', 'rhs']) || !Array.isArray(value.matrix) || value.matrix.length < 1 || value.matrix.length > 6)
      throw new Error('invalid-shape: matrix dimension must be 1 to 6.')
    const size = value.matrix.length
    value.matrix.forEach(row => rationalArray(row, size, size))
    rationalArray(value.rhs, size, size)
  } else {
    if (!fields(value, ['radicand', 'primes']) || !exactInteger(value.radicand)
      || !Array.isArray(value.primes) || value.primes.length !== 3 || !value.primes.every(exactInteger))
      throw new Error('invalid-parameters: expected bounded quadratic fixture values.')
  }
  return value as SageParameters
}
