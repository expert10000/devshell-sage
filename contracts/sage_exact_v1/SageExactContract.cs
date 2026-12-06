using System.Globalization;
using System.Numerics;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace BatchLauncher;

internal abstract record SageExactParameters;
internal sealed record SageRational(BigInteger Numerator, BigInteger Denominator);
internal sealed record SageRationalAdd(SageRational Left, SageRational Right) : SageExactParameters;
internal sealed record SagePolynomial(IReadOnlyList<SageRational> Coefficients) : SageExactParameters;
internal sealed record SageMatrix(IReadOnlyList<IReadOnlyList<SageRational>> Rows,
    IReadOnlyList<SageRational> RightHandSide) : SageExactParameters;
internal sealed record SageQuadratic(BigInteger Radicand, IReadOnlyList<BigInteger> Primes) : SageExactParameters;
internal sealed record SageExactRequestV1(string Operation, SageExactParameters Parameters);

internal static class SageExactContract
{
    internal const int Version = 1;
    private static readonly Regex Integer = new("^-?(0|[1-9][0-9]{0,17})$", RegexOptions.CultureInvariant);

    private static BigInteger Number(JsonElement element)
    {
        if (element.ValueKind != JsonValueKind.String || !Integer.IsMatch(element.GetString() ?? ""))
            throw new InvalidOperationException("invalid-exact-value: expected a bounded decimal string.");
        return BigInteger.Parse(element.GetString()!, CultureInfo.InvariantCulture);
    }

    private static void Fields(JsonElement element, params string[] expected)
    {
        if (element.ValueKind != JsonValueKind.Object || element.EnumerateObject().Select(item => item.Name)
            .OrderBy(item => item, StringComparer.Ordinal).SequenceEqual(expected.OrderBy(item => item, StringComparer.Ordinal)) == false)
            throw new InvalidOperationException("invalid-parameters: unexpected typed fields.");
    }

    private static SageRational Rational(JsonElement element)
    {
        Fields(element, "numerator", "denominator");
        var numerator = Number(element.GetProperty("numerator"));
        var denominator = Number(element.GetProperty("denominator"));
        if (denominator.IsZero) throw new InvalidOperationException("zero-denominator: denominator must be nonzero.");
        if (denominator.Sign < 0) { numerator = -numerator; denominator = -denominator; }
        var divisor = BigInteger.GreatestCommonDivisor(BigInteger.Abs(numerator), denominator);
        return new SageRational(numerator / divisor, denominator / divisor);
    }

    private static IReadOnlyList<SageRational> RationalArray(JsonElement element, int min, int max)
    {
        if (element.ValueKind != JsonValueKind.Array || element.GetArrayLength() < min || element.GetArrayLength() > max)
            throw new InvalidOperationException("invalid-shape: exact array length is out of bounds.");
        return element.EnumerateArray().Select(Rational).ToArray();
    }

    internal static SageExactRequestV1 Parse(string operation, JsonElement parameters)
    {
        SageExactParameters typed;
        switch (operation)
        {
            case "rational.add":
                Fields(parameters, "left", "right");
                typed = new SageRationalAdd(Rational(parameters.GetProperty("left")), Rational(parameters.GetProperty("right")));
                break;
            case "polynomial.factor":
                Fields(parameters, "coefficients");
                var coefficients = RationalArray(parameters.GetProperty("coefficients"), 2, 7);
                if (coefficients[^1].Numerator.IsZero)
                    throw new InvalidOperationException("invalid-polynomial: leading coefficient must be nonzero.");
                typed = new SagePolynomial(coefficients);
                break;
            case "matrix.solve":
                Fields(parameters, "matrix", "rhs");
                var matrix = parameters.GetProperty("matrix");
                if (matrix.ValueKind != JsonValueKind.Array || matrix.GetArrayLength() is < 1 or > 6)
                    throw new InvalidOperationException("invalid-shape: matrix dimension must be 1 to 6.");
                var size = matrix.GetArrayLength();
                var rows = matrix.EnumerateArray().Select(row => RationalArray(row, size, size)).ToArray();
                typed = new SageMatrix(rows, RationalArray(parameters.GetProperty("rhs"), size, size));
                break;
            case "number-field.quadratic.inspect":
                Fields(parameters, "radicand", "primes");
                var primes = parameters.GetProperty("primes");
                if (primes.ValueKind != JsonValueKind.Array || primes.GetArrayLength() != 3)
                    throw new InvalidOperationException("invalid-shape: expected three primes.");
                typed = new SageQuadratic(Number(parameters.GetProperty("radicand")), primes.EnumerateArray().Select(Number).ToArray());
                break;
            default:
                throw new InvalidOperationException("unsupported-operation: exact operation is not registered.");
        }
        return new SageExactRequestV1(operation, typed);
    }

    internal static void ValidateResult(JsonElement result, string operation)
    {
        if (result.GetProperty("schemaVersion").GetInt32() != Version
            || result.GetProperty("runtimeId").GetString() != "sage-wsl"
            || result.GetProperty("recipeId").GetString() != "sage.exact.v1"
            || result.GetProperty("operation").GetString() != operation
            || result.GetProperty("artifacts").GetArrayLength() != 0)
            throw new InvalidDataException("Sage exact result contract changed.");
        var state = result.GetProperty("state").GetString();
        if (state == "succeeded")
        {
            var value = result.GetProperty("result");
            if (result.GetProperty("exitCode").GetInt32() != 0 || value.ValueKind != JsonValueKind.Object
                || result.GetProperty("diagnostics").GetArrayLength() != 0)
                throw new InvalidDataException("Sage exact success result has an invalid shape.");
            var required = operation switch
            {
                "rational.add" => "sum", "polynomial.factor" => "factors",
                "matrix.solve" => "solution", "number-field.quadratic.inspect" => "splitting", _ => ""
            };
            if (required.Length == 0 || !value.TryGetProperty(required, out _))
                throw new InvalidDataException("Sage exact result is missing its typed value.");
        }
        else if (state == "failed")
        {
            if (result.GetProperty("result").ValueKind != JsonValueKind.Null
                || result.GetProperty("diagnostics").GetArrayLength() == 0
                || !result.GetProperty("diagnostics")[0].TryGetProperty("code", out _))
                throw new InvalidDataException("Sage exact rejection has no diagnostic code.");
        }
        else throw new InvalidDataException("Sage exact result state is invalid.");
    }
}
