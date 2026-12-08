import type { SageOperation } from '../../../../contracts/sage_exact_v1/contract'

export type SageCommandGroup = 'Exact arithmetic' | 'Polynomials' | 'Linear systems' | 'Quadratic field' | '3D surfaces'
export type SageCommandEntry = { group: SageCommandGroup; family: string; command: string; note: string; style?: string }
export type SageCommandTreeGroup = {
  group: SageCommandGroup
  label: string
  description: string
  operation: SageOperation | 'surface.sample'
  families: readonly { label: string; description: string }[]
}

export const sageCommandTree: readonly SageCommandTreeGroup[] = [
  {
    group: 'Exact arithmetic', label: 'Arithmetic', operation: 'rational.add',
    description: 'Add two bounded integers or rational numbers and keep the exact fraction.',
    families: [
      { label: 'Integer sums', description: 'Small, signed, zero, and larger integer examples.' },
      { label: 'Rational sums', description: 'Exact fractions, cancellation, and question forms.' },
      { label: 'Call forms', description: 'Function and typed-operation spellings for the same addition.' },
      { label: 'Terminal paste', description: 'One copied command-line prompt, normalized before review.' }
    ]
  },
  {
    group: 'Polynomials', label: 'Polynomials', operation: 'polynomial.factor',
    description: 'Factor a rational polynomial of degree at most six from an expression or coefficient list.',
    families: [
      { label: 'Low-degree expressions', description: 'Quadratics and cubics, including repeated and irreducible factors.' },
      { label: 'Higher-degree expressions', description: 'Quartic through degree-six examples within the exact input bound.' },
      { label: 'Coefficient vectors', description: 'Constant-first rational coefficient lists and typed forms.' },
      { label: 'Terminal paste', description: 'One Sage or MATLAB-like prompt line, normalized before review.' }
    ]
  },
  {
    group: 'Linear systems', label: 'Matrices', operation: 'matrix.solve',
    description: 'Solve one bounded square rational system with a unique exact solution.',
    families: [
      { label: 'Small systems', description: 'Scalar and two-by-two systems with signed entries.' },
      { label: 'Diagonal and rational', description: 'Diagonal systems and fractional matrix entries.' },
      { label: 'Three-by-three', description: 'Bounded three-by-three identity and diagonal examples.' },
      { label: 'Literal call forms', description: 'Literal solve, mldivide, linsolve, and backslash notation.' }
    ]
  },
  {
    group: 'Quadratic field', label: 'Fields', operation: 'number-field.quadratic.inspect',
    description: 'Inspect the pinned Q(√2) fixture and prime splitting for 2, 3, and 7.',
    families: [
      { label: 'Pinned fixture', description: 'The exact registered field operation and its aliases.' },
      { label: 'Field notation', description: 'Readable Q(sqrt(2)) and Q(√2) spellings.' },
      { label: 'Terminal paste', description: 'A single copied Command Window line.' }
    ]
  },
  {
    group: '3D surfaces', label: 'Surfaces', operation: 'surface.sample',
    description: 'Sample the fixed Sage paraboloid z = x² + y² on a 9×9 exact rational grid.',
    families: [
      { label: 'Pinned surface', description: 'One fixed bounded spatial operation and its typed alias.' },
      { label: 'Plotting aliases', description: 'Familiar literal plotting names that resolve to the same fixed fixture.' },
      { label: 'Terminal paste', description: 'One copied command prompt, normalized before review.' }
    ]
  }
]

const entries = (group: SageCommandGroup, family: string, commands: readonly (readonly [string, string, string?])[]): SageCommandEntry[] =>
  commands.map(([command, note, style]) => ({ group, family, command, note, style }))

// Every leaf is resolved against the exact v1 contract in tests/sage-prompt-contract.mjs.
export const sageCommandCatalog: SageCommandEntry[] = [
  ...entries('Exact arithmetic', 'Integer sums', [
    ['2+2', 'Small integer sum'],
    ['-7+12', 'Signed integer sum'],
    ['0+0', 'Zero plus zero'],
    ['1000000000+1', 'Larger exact integers'],
    ['plus 7 -2', 'Plus alias'],
    ['plus(7,-2)', 'Function alias'],
    ['sage> -4 + 9', 'Sage prompt paste']
  ]),
  ...entries('Exact arithmetic', 'Rational sums', [
    ['1/3 + 1/6', 'Exact fractions'],
    ['-2/3 + 5/7', 'Signed fractions'],
    ['-5/12 + 5/12', 'Exact cancellation'],
    ['3/4 + 7/8', 'Improper result'],
    ['what is 1/3 + 1/6?', 'Question form'],
    ['sum of 1/3 and 1/6', 'Natural language'],
    ['add 1/3 1/6', 'Command form'],
    ['add -2/3 and 5/7', 'Command with and'],
    ['sum -2/3 5/7', 'Sum alias'],
    ['add [1/3, 1/6]', 'Bracketed pair'],
    ['add: 5/12, 7/12', 'Labeled pair']
  ]),
  ...entries('Exact arithmetic', 'Call forms', [
    ['rational.add 1/3 1/6', 'Typed operation name'],
    ['add(1/3, 1/6)', 'Function form'],
    ['sum(1/3, 1/6)', 'Function alias'],
    ['rational.add(1/3,1/6)', 'Typed function form']
  ]),
  ...entries('Exact arithmetic', 'Terminal paste', [
    ['>> plus(1/3, 1/6);', 'Command Window paste', 'MATLAB-like']
  ]),
  ...entries('Polynomials', 'Low-degree expressions', [
    ['factor x^2 - 1', 'Difference of squares'],
    ['factor(x^2-1)', 'Symbolic function form', 'MATLAB-like'],
    ['factor x^3 - 6*x^2 + 11*x - 6', 'Cubic with rational roots'],
    ['factor(x^3 - 6*x^2 + 11*x - 6)', 'Symbolic cubic', 'MATLAB-like'],
    ['factor x^3 - x', 'Three distinct roots'],
    ['factor 3*x^2 - 12', 'Scaled quadratic'],
    ['factor x^2 + 2*x + 1', 'Repeated root'],
    ['factor -x^2 + 1', 'Negative leading term'],
    ['factor x^2 + x + 1', 'Irreducible quadratic'],
    ['factor x^3 + 2*x^2 + x', 'Zero and repeated root']
  ]),
  ...entries('Polynomials', 'Higher-degree expressions', [
    ['factor x^4 - 1', 'Quartic difference'],
    ['factor(x^4-1)', 'Symbolic quartic', 'MATLAB-like'],
    ['factor x^4 - 5*x^2 + 4', 'Quartic with four roots'],
    ['factor x^6 - 1', 'Degree six bound'],
    ['factor x^6 + 2*x^3 + 1', 'Repeated cubic factor'],
    ['factor x^5 - x', 'Odd-degree example'],
    ['factor 2*x^3 + 3*x^2 - 2*x - 3', 'Mixed coefficients'],
    ['factor x^4 + 2*x^2 + 1', 'Repeated quadratic']
  ]),
  ...entries('Polynomials', 'Coefficient vectors', [
    ['factor 1/2*x^2 - 1/2', 'Rational expression'],
    ['factor -1, 0, 1', 'Coefficient list, constant first'],
    ['factor [-1, 0, 1]', 'Bracketed coefficients'],
    ['factor coefficients: -1, 0, 1', 'Labeled coefficients'],
    ['polynomial.factor 2, -3, 1', 'Typed operation name'],
    ['polynomial.factor(2,-3,1)', 'Typed function form'],
    ['factor [2 -3 1]', 'Space-separated coefficients'],
    ['factor 1/2, 0, 1', 'Rational coefficient list']
  ]),
  ...entries('Polynomials', 'Terminal paste', [
    ['>> factor(x^2-1);', 'Command Window paste', 'MATLAB-like'],
    ['sage> factor x^4 - 1', 'Sage prompt paste']
  ]),
  ...entries('Linear systems', 'Small systems', [
    ['solve 1 | 2', 'One equation'],
    ['solve 2 | 4', 'Scalar system'],
    ['solve 2,1; 1,1 | 5,3', 'Two equations'],
    ['solve [2,1; 1,1] | [5,3]', 'Bracketed matrix'],
    ['matrix.solve 2,1; 1,1 | 5,3', 'Typed operation name'],
    ['solve 1,1; 1,-1 | 4,2', 'Signed entries'],
    ['solve [1 2; 3 4] | [5; 6]', 'Space-separated matrix'],
    ['solve 1,2;3,5 | 1,2', 'Mixed linear system'],
    ['solve [1 2;3 5] | [1;2]', 'Literal mixed system'],
    ['solve 3,1;1,2 | 10,8', 'Another invertible system'],
    ['solve 1,0;0,1 | -2,7', 'Signed right-hand side']
  ]),
  ...entries('Linear systems', 'Diagonal and rational', [
    ['solve 1/2,0; 0,1/3 | 1,2', 'Rational diagonal'],
    ['solve 3,0; 0,2 | 9,4', 'Integer diagonal'],
    ['solve [2 0; 0 2] | [4; 6]', 'Bracketed diagonal'],
    ['solve [1/2 0;0 1/3] | [1;2]', 'Rational matrix literal'],
    ['solve 1/2,1/3; 1/4,1/2 | 1,1', 'Mixed rational entries']
  ]),
  ...entries('Linear systems', 'Three-by-three', [
    ['solve 1,0,0; 0,1,0; 0,0,1 | 2,3,4', 'Three by three identity'],
    ['solve [1 0 0;0 1 0;0 0 1] | [2;3;4]', 'Bracketed three by three'],
    ['solve 1,0,0;0,2,0;0,0,3 | 1,4,9', 'Three by three diagonal'],
    ['solve [1 0 0;0 2 0;0 0 3] | [1;4;9]', 'Literal three by three']
  ]),
  ...entries('Linear systems', 'Literal call forms', [
    ['solve([2 1;1 1],[5;3])', 'Function form'],
    ['matrix.solve([2 1;1 1],[5;3])', 'Typed function form'],
    ['mldivide([2 1;1 1],[5;3])', 'Literal left division', 'MATLAB-like'],
    ['mldivide([3 1;1 2],[10;8])', 'Alternate left division', 'MATLAB-like'],
    ['linsolve([2 1;1 1],[5;3])', 'Literal solve call', 'MATLAB-like'],
    ['[2 1;1 1]\\[5;3]', 'Literal backslash', 'MATLAB-like'],
    ['>> [2 1;1 1]\\[5;3];', 'Command Window paste', 'MATLAB-like'],
    ['mldivide([1 0 0;0 1 0;0 0 1],[2;3;4])', 'Three by three left division', 'MATLAB-like']
  ]),
  ...entries('Quadratic field', 'Pinned fixture', [
    ['field 2', 'Pinned Q(√2) fixture'],
    ['field(2)', 'Function form'],
    ['quadratic 2', 'Command alias'],
    ['quadratic(2)', 'Function alias']
  ]),
  ...entries('Quadratic field', 'Field notation', [
    ['inspect Q(sqrt(2))', 'Readable notation'],
    ['Q(sqrt(2))', 'Direct notation'],
    ['Q(√2)', 'Unicode radical'],
    ['number-field.quadratic.inspect 2', 'Typed operation name']
  ]),
  ...entries('Quadratic field', 'Terminal paste', [
    ['>> field(2);', 'Command Window paste']
  ]),
  ...entries('3D surfaces', 'Pinned surface', [
    ['surface paraboloid', '9×9 exact rational grid'],
    ['surface(paraboloid)', 'Literal call form']
  ]),
  ...entries('3D surfaces', 'Plotting aliases', [
    ['surf paraboloid', 'Surface alias', 'MATLAB-like'],
    ['surf(paraboloid)', 'Literal surface call', 'MATLAB-like'],
    ['plot3d paraboloid', '3D plotting alias'],
    ['plot3d(paraboloid)', 'Literal 3D plotting call'],
    ['meshgrid paraboloid', 'Fixed sample grid alias', 'MATLAB-like']
  ]),
  ...entries('3D surfaces', 'Terminal paste', [
    ['>> surf(paraboloid);', 'Command Window paste', 'MATLAB-like'],
    ['sage> surface paraboloid', 'Sage prompt paste']
  ])
]
