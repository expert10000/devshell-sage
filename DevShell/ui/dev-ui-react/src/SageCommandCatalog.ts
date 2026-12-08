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
      { label: 'Differences', description: 'Subtraction is reviewed as rational addition with a signed second value.' },
      { label: 'Sign and bounds', description: 'Cancellation, zeros, and values near the exact input bound.' },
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
      { label: 'Rational polynomials', description: 'Fractional coefficients and signed leading terms.' },
      { label: 'Named input', description: 'Explicit polynomial and constant-first coefficient labels.' },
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
      { label: 'Four to six variables', description: 'Sparse and diagonal systems up to the six-variable limit.' },
      { label: 'Labeled systems', description: 'Named matrix and right-hand-side literals.' },
      { label: 'Literal call forms', description: 'Literal solve, mldivide, linsolve, and backslash notation.' }
    ]
  },
  {
    group: 'Quadratic field', label: 'Fields', operation: 'number-field.quadratic.inspect',
    description: 'Inspect the pinned Q(√2) fixture and prime splitting for 2, 3, and 7.',
    families: [
      { label: 'Pinned fixture', description: 'The exact registered field operation and its aliases.' },
      { label: 'Field notation', description: 'Readable Q(sqrt(2)) and Q(√2) spellings.' },
      { label: 'Prime splitting', description: 'The exact registered primes 2, 3, and 7 only.' },
      { label: 'Terminal paste', description: 'A single copied Command Window line.' }
    ]
  },
  {
    group: '3D surfaces', label: 'Surfaces', operation: 'surface.sample',
    description: 'Sample the fixed Sage paraboloid z = x² + y² on a 9×9 exact rational grid.',
    families: [
      { label: 'Pinned surface', description: 'One fixed bounded spatial operation and its typed alias.' },
      { label: 'Plotting aliases', description: 'Familiar literal plotting names that resolve to the same fixed fixture.' },
      { label: 'Fixed formula', description: 'Only the pinned z=x²+y² formula and 9×9 grid.' },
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
    ['sage> -4 + 9', 'Sage prompt paste'],
    ['add 12 -5', 'Two signed integers'],
    ['sum 99 1', 'Carry into three digits'],
    ['what is -8 + 13?', 'Signed question'],
    ['plus(0,17)', 'Zero identity in call form']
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
    ['add: 5/12, 7/12', 'Labeled pair'],
    ['add 7/9 -2/9', 'Common-denominator difference'],
    ['sum of -3/8 and 5/8', 'Signed natural language'],
    ['what is 11/12 + 1/6?', 'Unequal denominators'],
    ['add 13/17 and 4/17', 'Numerators cross one']
  ]),
  ...entries('Exact arithmetic', 'Differences', [
    ['5/4 - 1/2', 'Exact infix subtraction'],
    ['what is 7/8 - 3/8?', 'Subtraction question'],
    ['subtract 1/3 from 1', 'Explicit operand order'],
    ['difference between 9/10 and 1/5', 'Difference phrase'],
    ['-2/3 - 1/6', 'Negative starting value'],
    ['3 minus 5', 'Spoken integer subtraction'],
    ['5/4 - -1/4', 'Subtracting a negative'],
    ['subtract -1/4 from 3/4', 'Signed subtrahend']
  ]),
  ...entries('Exact arithmetic', 'Sign and bounds', [
    ['add 999999999999999999 -999999999999999999', 'Largest accepted input magnitudes cancel'],
    ['add 0 -7/11', 'Zero on the left'],
    ['add -7/11 0', 'Zero on the right'],
    ['add 17/9 -8/9', 'Improper signed fractions'],
    ['add -1/2 -1/2', 'Two negative fractions'],
    ['add 3/7 -2/7', 'Same-denominator signs'],
    ['add 999999999999999999 1', 'Bounded inputs with a larger result']
  ]),
  ...entries('Exact arithmetic', 'Call forms', [
    ['rational.add 1/3 1/6', 'Typed operation name'],
    ['add(1/3, 1/6)', 'Function form'],
    ['sum(1/3, 1/6)', 'Function alias'],
    ['rational.add(1/3,1/6)', 'Typed function form'],
    ['plus(7/9,-2/9)', 'Signed function arguments'],
    ['sum(-1/2,-1/2)', 'Negative function arguments'],
    ['rational.add(0,17/23)', 'Typed call with zero']
  ]),
  ...entries('Exact arithmetic', 'Terminal paste', [
    ['>> plus(1/3, 1/6);', 'Command Window paste', 'MATLAB-like'],
    ['sage> add 3/7 -2/7', 'Sage prompt paste'],
    ['>>> rational.add(2,3)', 'Python-style prompt paste'],
    ['>> 5/4 - 1/2;', 'Command Window difference', 'MATLAB-like']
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
    ['factor x^3 + 2*x^2 + x', 'Zero and repeated root'],
    ['factor x^2 - 4', 'Difference of squares with scale'],
    ['factor x^2 - 2*x + 1', 'Repeated root at one'],
    ['factor 2*x^2 + 3*x + 1', 'Nonmonic quadratic'],
    ['factor x^3 - 1', 'Difference of cubes']
  ]),
  ...entries('Polynomials', 'Higher-degree expressions', [
    ['factor x^4 - 1', 'Quartic difference'],
    ['factor(x^4-1)', 'Symbolic quartic', 'MATLAB-like'],
    ['factor x^4 - 5*x^2 + 4', 'Quartic with four roots'],
    ['factor x^6 - 1', 'Degree six bound'],
    ['factor x^6 + 2*x^3 + 1', 'Repeated cubic factor'],
    ['factor x^5 - x', 'Odd-degree example'],
    ['factor 2*x^3 + 3*x^2 - 2*x - 3', 'Mixed coefficients'],
    ['factor x^4 + 2*x^2 + 1', 'Repeated quadratic'],
    ['factor x^5 - 1', 'Fifth-power difference'],
    ['factor x^6 - x^3', 'Degree-six common factor'],
    ['factor x^4 - 2*x^2 + 1', 'Repeated quadratic product'],
    ['factor x^6 + x^3', 'Degree-six sum with zero root']
  ]),
  ...entries('Polynomials', 'Rational polynomials', [
    ['factor 1/3*x^2 - 1/3', 'Fractional scale'],
    ['factor -1/2*x^3 + 1/2*x', 'Negative fractional leading term'],
    ['factor 3/4*x^2 - 3/2*x + 3/4', 'Repeated rational root'],
    ['factor x^2 - 2/3*x + 1/9', 'Rational root at one third'],
    ['factor 2/5*x^4 - 2/5', 'Scaled quartic'],
    ['factor 5/6*x^3 - 5/6*x', 'Scaled cubic'],
    ['factor -x^2 + 1/4', 'Signed quadratic with fractional constant']
  ]),
  ...entries('Polynomials', 'Named input', [
    ['factor polynomial: x^2 - 1', 'Explicit polynomial label'],
    ['factor over QQ: x^3 - x', 'Rational coefficient field'],
    ['factor polynomial x^2 - 2*x + 1', 'Polynomial phrase'],
    ['factor coefficients ascending: -1, 0, 1', 'Explicit constant-first order'],
    ['factor coeffs: -1, 0, 1', 'Short coefficient label'],
    ['factor from coefficients: -1, 0, 1', 'Coefficient provenance phrase'],
    ['polyfactor x^4 - 1', 'Short factor alias'],
    ['factorpoly(-1,0,1)', 'Coefficient call alias']
  ]),
  ...entries('Polynomials', 'Coefficient vectors', [
    ['factor 1/2*x^2 - 1/2', 'Rational expression'],
    ['factor -1, 0, 1', 'Coefficient list, constant first'],
    ['factor [-1, 0, 1]', 'Bracketed coefficients'],
    ['factor coefficients: -1, 0, 1', 'Labeled coefficients'],
    ['polynomial.factor 2, -3, 1', 'Typed operation name'],
    ['polynomial.factor(2,-3,1)', 'Typed function form'],
    ['factor [2 -3 1]', 'Space-separated coefficients'],
    ['factor 1/2, 0, 1', 'Rational coefficient list'],
    ['factor [1, -2, 1]', 'Repeated-root vector'],
    ['factor [1/2, -1, 1/2]', 'Fractional coefficient vector'],
    ['polynomial.factor coefficients ascending: 1, -2, 1', 'Typed labeled vector'],
    ['factor coeffs: 2, 0, -3, 1', 'Cubic coefficient vector']
  ]),
  ...entries('Polynomials', 'Terminal paste', [
    ['>> factor(x^2-1);', 'Command Window paste', 'MATLAB-like'],
    ['sage> factor x^4 - 1', 'Sage prompt paste'],
    ['>>> factor(-1,0,1)', 'Python-style prompt paste'],
    ['>> polyfactor(x^3-x);', 'Short function alias', 'MATLAB-like']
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
    ['solve 1,0;0,1 | -2,7', 'Signed right-hand side'],
    ['solve 4,1; 2,3 | 9,8', 'Invertible integer system'],
    ['solve -2,1; 1,3 | 0,7', 'Negative coefficient'],
    ['solve 0,1; 1,0 | 7,9', 'Variable swap']
  ]),
  ...entries('Linear systems', 'Diagonal and rational', [
    ['solve 1/2,0; 0,1/3 | 1,2', 'Rational diagonal'],
    ['solve 3,0; 0,2 | 9,4', 'Integer diagonal'],
    ['solve [2 0; 0 2] | [4; 6]', 'Bracketed diagonal'],
    ['solve [1/2 0;0 1/3] | [1;2]', 'Rational matrix literal'],
    ['solve 1/2,1/3; 1/4,1/2 | 1,1', 'Mixed rational entries'],
    ['solve 2/3,0;0,3/4 | 4/3,3/2', 'Fractional diagonal and right-hand side'],
    ['solve -1/2,0;0,1/5 | 1,1', 'Signed rational diagonal']
  ]),
  ...entries('Linear systems', 'Three-by-three', [
    ['solve 1,0,0; 0,1,0; 0,0,1 | 2,3,4', 'Three by three identity'],
    ['solve [1 0 0;0 1 0;0 0 1] | [2;3;4]', 'Bracketed three by three'],
    ['solve 1,0,0;0,2,0;0,0,3 | 1,4,9', 'Three by three diagonal'],
    ['solve [1 0 0;0 2 0;0 0 3] | [1;4;9]', 'Literal three by three'],
    ['solve 2,0,0; 0,3,0; 0,0,4 | 4,9,16', 'Three independent equations'],
    ['solve 1,1,0;0,1,1;0,0,1 | 3,5,3', 'Upper triangular system']
  ]),
  ...entries('Linear systems', 'Four to six variables', [
    ['solve 1,0,0,0;0,1,0,0;0,0,1,0;0,0,0,1 | 1,2,3,4', 'Four-variable identity'],
    ['solve 2,0,0,0;0,3,0,0;0,0,4,0;0,0,0,5 | 2,6,12,20', 'Four-variable diagonal'],
    ['solve 1,1,0,0;0,1,1,0;0,0,1,1;0,0,0,1 | 4,3,2,1', 'Four-variable triangular'],
    ['solve 1,0,0,0,0;0,1,0,0,0;0,0,1,0,0;0,0,0,1,0;0,0,0,0,1 | 1,2,3,4,5', 'Five-variable identity'],
    ['solve 1,0,0,0,0,0;0,1,0,0,0,0;0,0,1,0,0,0;0,0,0,1,0,0;0,0,0,0,1,0;0,0,0,0,0,1 | 1,2,3,4,5,6', 'Six-variable bound']
  ]),
  ...entries('Linear systems', 'Labeled systems', [
    ['solve matrix: 2,1;1,1 | rhs: 5,3', 'Named matrix and right-hand side'],
    ['solve A: [2 1;1 1] | b: [5;3]', 'Conventional A and b notation'],
    ['matrix.solve matrix: [3 1;1 2] | rhs: [10;8]', 'Typed labeled system'],
    ['linsolve [2 1;1 1] | [5;3]', 'Linear solve alias', 'MATLAB-like'],
    ['mldivide [2 1;1 1] | [5;3]', 'Left-division alias', 'MATLAB-like'],
    ['leftdivide [2 1;1 1] | [5;3]', 'Explicit left-division name'],
    ['solve A: 1/2,0;0,1/3 | b: 1,2', 'Labeled rational system']
  ]),
  ...entries('Linear systems', 'Literal call forms', [
    ['solve([2 1;1 1],[5;3])', 'Function form'],
    ['matrix.solve([2 1;1 1],[5;3])', 'Typed function form'],
    ['mldivide([2 1;1 1],[5;3])', 'Literal left division', 'MATLAB-like'],
    ['mldivide([3 1;1 2],[10;8])', 'Alternate left division', 'MATLAB-like'],
    ['linsolve([2 1;1 1],[5;3])', 'Literal solve call', 'MATLAB-like'],
    ['[2 1;1 1]\\[5;3]', 'Literal backslash', 'MATLAB-like'],
    ['>> [2 1;1 1]\\[5;3];', 'Command Window paste', 'MATLAB-like'],
    ['mldivide([1 0 0;0 1 0;0 0 1],[2;3;4])', 'Three by three left division', 'MATLAB-like'],
    ['solve([4 1;2 3],[9;8])', 'Alternate literal solve'],
    ['linsolve([1 1 0;0 1 1;0 0 1],[3;5;3])', 'Three-variable literal call', 'MATLAB-like'],
    ['leftdivide([2 1;1 1],[5;3])', 'Explicit left-division call'],
    ['>> mldivide([2 1;1 1],[5;3]);', 'Command Window call', 'MATLAB-like']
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
    ['number-field.quadratic.inspect 2', 'Typed operation name'],
    ['inspect Q(√2)', 'Unicode radical inspection'],
    ['field Q(sqrt(2))', 'Explicit field argument'],
    ['quadratic Q(√2)', 'Readable quadratic argument']
  ]),
  ...entries('Quadratic field', 'Prime splitting', [
    ['field radicand: 2', 'Pinned radicand label'],
    ['field 2 primes 2,3,7', 'Pinned prime list'],
    ['split 2,3,7 in Q(sqrt(2))', 'Prime splitting phrase'],
    ['split 2,3,7 in Q(√2)', 'Unicode prime splitting phrase'],
    ['quadratic radicand: 2', 'Quadratic fixture label']
  ]),
  ...entries('Quadratic field', 'Terminal paste', [
    ['>> field(2);', 'Command Window paste'],
    ['sage> inspect Q(√2)', 'Sage prompt paste'],
    ['>>> field radicand: 2', 'Python-style prompt paste']
  ]),
  ...entries('3D surfaces', 'Pinned surface', [
    ['surface paraboloid', '9×9 exact rational grid'],
    ['surface(paraboloid)', 'Literal call form'],
    ['surface.sample paraboloid', 'Typed surface recipe'],
    ['surface paraboloid grid 9', 'Explicit fixed grid'],
    ['surface paraboloid x=-2..2 y=-2..2 step=1/2', 'Explicit fixed domain']
  ]),
  ...entries('3D surfaces', 'Plotting aliases', [
    ['surf paraboloid', 'Surface alias', 'MATLAB-like'],
    ['surf(paraboloid)', 'Literal surface call', 'MATLAB-like'],
    ['plot3d paraboloid', '3D plotting alias'],
    ['plot3d(paraboloid)', 'Literal 3D plotting call'],
    ['meshgrid paraboloid', 'Fixed sample grid alias', 'MATLAB-like'],
    ['meshgrid(paraboloid)', 'Grid call alias', 'MATLAB-like'],
    ['view3d paraboloid', 'View alias'],
    ['mesh(paraboloid)', 'Triangulated surface alias', 'MATLAB-like'],
    ['sample paraboloid', 'Fixed sample alias'],
    ['plot surface paraboloid', 'Plot surface phrase']
  ]),
  ...entries('3D surfaces', 'Fixed formula', [
    ['surface z=x^2+y^2', 'Exact pinned formula'],
    ['surface x^2+y^2', 'Exact formula without z label'],
    ['surf z=x^2+y^2', 'Pinned formula with surf alias', 'MATLAB-like'],
    ['plot3d z=x^2+y^2', 'Pinned formula with plot3d alias'],
    ['view3d z=x^2+y^2', 'Pinned formula with view alias'],
    ['3d paraboloid', 'Short spatial fixture phrase']
  ]),
  ...entries('3D surfaces', 'Terminal paste', [
    ['>> surf(paraboloid);', 'Command Window paste', 'MATLAB-like'],
    ['sage> surface paraboloid', 'Sage prompt paste'],
    ['>> plot3d(paraboloid);', 'Command Window plot alias', 'MATLAB-like'],
    ['>>> surface z=x^2+y^2', 'Python-style prompt paste']
  ])
]
