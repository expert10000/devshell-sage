# Sage command tree

The app's **SageMath → Tests → Command tree** has 88 usable leaves in 15 task branches. Select a branch to see its examples, then choose **Use command** or **Copy**. Use fills the prompt and updates the typed request preview; it does not run Sage. Press **Run command** only after reviewing the operation and parameters. Search stays within the selected branch. **Start here**, **Favorites**, and **All commands** are shortcuts above the four operation groups.

~~~text
Start here                         4 examples
Arithmetic                         23 examples · rational.add
  Integer sums                      7
  Rational sums                    11
  Call forms                        4
  Terminal paste                    1
Polynomials                        28 examples · polynomial.factor
  Low-degree expressions           10
  Higher-degree expressions         8
  Coefficient vectors               8
  Terminal paste                    2
Matrices                           28 examples · matrix.solve
  Small systems                    11
  Diagonal and rational             5
  Three-by-three                    4
  Literal call forms                8
Fields                              9 examples · number-field.quadratic.inspect
  Pinned fixture                    4
  Field notation                    4
  Terminal paste                    1
~~~

Examples to paste directly:

~~~text
add -2/3 and 5/7
factor x^4 - 5*x^2 + 4
factor [-1, 0, 1]
solve [1/2 0;0 1/3] | [1;2]
mldivide([3 1;1 2],[10;8])
[2 1;1 1]\[5;3]
Q(√2)
~~~

The tree is a navigator for the four exact version 1 operations. Polynomial expressions accept rational coefficients and powers through six; matrix inputs are square with dimensions one through six. The field branch is fixed to Q(√2) and primes 2, 3, and 7. A Command Window or Sage prompt prefix is stripped before resolving one command. Variables, assignment, executable text, and multiple pasted commands are rejected. Every tree leaf is checked by the prompt contract test; the catalog source is [SageCommandCatalog.ts](../DevShell/ui/dev-ui-react/src/SageCommandCatalog.ts).
