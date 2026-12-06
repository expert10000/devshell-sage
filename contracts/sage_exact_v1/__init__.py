"""Version 1 typed Sage exact request and result boundary.

No executable expression, Python source, or arbitrary notebook cell is part of this contract.
The JSON Schemas beside this module are the wire format for desktop, worker, notebooks,
and a future service. Keep diagnostic codes stable when changing validation.
"""

from fractions import Fraction
from pathlib import Path
import re
from typing import TypedDict


VERSION = 1
RUNTIME = 'sage-wsl'
RECIPE = 'sage.exact.v1'
OPERATIONS = ('rational.add', 'polynomial.factor', 'matrix.solve', 'number-field.quadratic.inspect')
INTEGER = re.compile(r'-?(?:0|[1-9][0-9]{0,17})\Z')
RUN_ID = re.compile(r'[A-Za-z0-9][A-Za-z0-9._-]{0,127}\Z')


class Rational(TypedDict):
    numerator: str
    denominator: str


class RequestError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def integer(value: object) -> int:
    if not isinstance(value, str) or not INTEGER.fullmatch(value):
        raise RequestError('invalid-exact-value', 'Exact integers must be bounded decimal strings.')
    return int(value)


def rational(value: object) -> Fraction:
    if not isinstance(value, dict) or set(value) != {'numerator', 'denominator'}:
        raise RequestError('invalid-exact-value', 'A rational needs numerator and denominator strings.')
    numerator, denominator = integer(value['numerator']), integer(value['denominator'])
    if denominator == 0:
        raise RequestError('zero-denominator', 'A rational denominator cannot be zero.')
    return Fraction(numerator, denominator)


def canonical_rational(value: Fraction) -> Rational:
    return {'numerator': str(value.numerator), 'denominator': str(value.denominator)}


def bounded_list(value: object, minimum: int, maximum: int, name: str) -> list:
    if not isinstance(value, list) or not minimum <= len(value) <= maximum:
        raise RequestError('invalid-shape', f'{name} must have {minimum} to {maximum} entries.')
    return value


def validate_parameters(operation: str, parameters: object) -> None:
    if not isinstance(parameters, dict):
        raise RequestError('invalid-parameters', 'parameters must be an object.')
    if operation == 'rational.add':
        if set(parameters) != {'left', 'right'}:
            raise RequestError('invalid-parameters', 'rational.add needs left and right.')
        rational(parameters['left']); rational(parameters['right'])
    elif operation == 'polynomial.factor':
        if set(parameters) != {'coefficients'}:
            raise RequestError('invalid-parameters', 'polynomial.factor needs coefficients.')
        coefficients = [rational(item) for item in bounded_list(parameters['coefficients'], 2, 7, 'coefficients')]
        if coefficients[-1] == 0:
            raise RequestError('invalid-polynomial', 'The leading coefficient must be nonzero.')
    elif operation == 'matrix.solve':
        if set(parameters) != {'matrix', 'rhs'}:
            raise RequestError('invalid-parameters', 'matrix.solve needs matrix and rhs.')
        rows = bounded_list(parameters['matrix'], 1, 6, 'matrix')
        size = len(rows)
        for row in rows:
            for item in bounded_list(row, size, size, 'matrix row'):
                rational(item)
        for item in bounded_list(parameters['rhs'], size, size, 'rhs'):
            rational(item)
    elif operation == 'number-field.quadratic.inspect':
        if set(parameters) != {'radicand', 'primes'}:
            raise RequestError('invalid-parameters', 'number-field.quadratic.inspect needs radicand and primes.')
        integer(parameters['radicand'])
        for item in bounded_list(parameters['primes'], 3, 3, 'primes'):
            integer(item)
    else:
        raise RequestError('unsupported-operation', 'The requested exact operation is not registered.')


def validate_request(request: object, request_path: Path) -> dict:
    if not isinstance(request, dict) or request.get('schemaVersion') != VERSION:
        raise RequestError('unsupported-schema', 'A version 1 request object is required.')
    if request.get('runtimeId') != RUNTIME or request.get('recipeId') != RECIPE:
        raise RequestError('unsupported-runtime', 'The Sage exact worker requires sage-wsl / sage.exact.v1.')
    if not isinstance(request.get('runId'), str) or not RUN_ID.fullmatch(request['runId']):
        raise RequestError('invalid-run-id', 'A bounded runId is required.')
    if request.get('operation') not in OPERATIONS:
        raise RequestError('unsupported-operation', 'The requested exact operation is not registered.')
    if set(request) - {'schemaVersion', 'runId', 'runtimeId', 'recipeId', 'operation', 'parameters', 'workingDirectory', 'timeoutSeconds'}:
        raise RequestError('unknown-field', 'The request contains an unsupported field.')
    if not isinstance(request.get('workingDirectory'), str) or Path(request['workingDirectory']).resolve(strict=True) != request_path.parent:
        raise RequestError('invalid-workdir', 'workingDirectory must be the request directory.')
    if 'timeoutSeconds' in request and (type(request['timeoutSeconds']) is not int or not 1 <= request['timeoutSeconds'] <= 300):
        raise RequestError('invalid-timeout', 'timeoutSeconds must be 1 to 300.')
    validate_parameters(request['operation'], request.get('parameters'))
    return request
