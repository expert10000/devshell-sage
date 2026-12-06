# Sage exact v1

This directory is the shared wire contract for the desktop, Sage worker, pinned notebook handoff, and a future local service. `request.schema.json` and `result.schema.json` define the version 1 JSON envelopes. `__init__.py`, `SageExactContract.cs`, and `contract.ts` provide language-specific typed validation. The app, worker, and notebook use these adapters; source fingerprints include the package files.

The only operations are `rational.add`, `polynomial.factor`, `matrix.solve`, and `number-field.quadratic.inspect`. Integers are bounded decimal strings. Rationals serialize with a positive denominator and reduced numerator/denominator. Inputs are data structures; expression text and executable Python are outside the contract. The quadratic-field operation is pinned to Q(√2) and primes 2, 3, 7. A new operation or larger result needs a new contract version and renewed qualification.

Worker diagnostics retain codes such as `invalid-exact-value`, `zero-denominator`, `invalid-shape`, `invalid-polynomial`, `singular-matrix`, `non-squarefree-field`, and `invalid-prime`. A notebook run alone does not grant L5: the desktop also checks that its source Sage result is managed and its matching L4 record is current.
