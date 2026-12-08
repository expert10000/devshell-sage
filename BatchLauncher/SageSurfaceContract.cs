using System.Text.Json;

namespace BatchLauncher;

public static class SageSurfaceContract
{
    public static void ValidateParameters(JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.Object || value.EnumerateObject().Count() != 2
            || !value.TryGetProperty("fixture", out var fixture) || fixture.GetString() != "paraboloid"
            || !value.TryGetProperty("gridSize", out var grid) || grid.ValueKind != JsonValueKind.Number
            || !grid.TryGetInt32(out var size) || size != 9)
            throw new InvalidOperationException("unsupported-fixture: Only the fixed 9 by 9 paraboloid is registered.");
    }
    public static void ValidateResult(JsonElement envelope, string runId)
    {
        if (envelope.ValueKind != JsonValueKind.Object || envelope.GetProperty("runId").GetString() != runId
            || envelope.GetProperty("recipeId").GetString() != "sage.surface.v1"
            || envelope.GetProperty("operation").GetString() != "surface.sample"
            || envelope.GetProperty("state").GetString() != "succeeded")
            throw new InvalidDataException("source-mismatch: Surface result identity or state differs.");
        var result = envelope.GetProperty("result");
        if (result.ValueKind != JsonValueKind.Object || result.EnumerateObject().Count() != 5
            || result.GetProperty("fixture").GetString() != "paraboloid"
            || result.GetProperty("gridSize").GetInt32() != 9
            || result.GetProperty("verified").ValueKind != JsonValueKind.True)
            throw new InvalidDataException("invalid-geometry: Surface fixture differs.");
        var vertices = result.GetProperty("vertices"); var triangles = result.GetProperty("triangles");
        if (vertices.ValueKind != JsonValueKind.Array || vertices.GetArrayLength() != 81
            || triangles.ValueKind != JsonValueKind.Array || triangles.GetArrayLength() != 128)
            throw new InvalidDataException("invalid-geometry: Surface dimensions differ.");
        for (var index = 0; index < 81; index++)
        {
            var vertex = vertices[index];
            var row = index / 9; var column = index % 9;
            var x = column - 4; var y = row - 4;
            if (vertex.ValueKind != JsonValueKind.Array || vertex.GetArrayLength() != 3
                || vertex[0].GetString() != Fraction(x, 2)
                || vertex[1].GetString() != Fraction(y, 2)
                || vertex[2].GetString() != Fraction(x * x + y * y, 4))
                throw new InvalidDataException("invalid-geometry: Vertex " + index + " differs from z=x²+y².");
        }
        for (var index = 0; index < 128; index++)
        {
            var triangle = triangles[index];
            var cell = index / 2; var a = cell / 8 * 9 + cell % 8;
            var expected = index % 2 == 0 ? new[] { a, a + 1, a + 9 } : new[] { a + 1, a + 10, a + 9 };
            if (triangle.ValueKind != JsonValueKind.Array || triangle.GetArrayLength() != 3
                || Enumerable.Range(0, 3).Any(part => triangle[part].ValueKind != JsonValueKind.Number
                    || triangle[part].GetInt32() != expected[part]))
                throw new InvalidDataException("invalid-geometry: Triangle " + index + " differs from the fixed grid.");
        }
    }
    private static string Fraction(int numerator, int denominator)
    {
        var gcd = GreatestCommonDivisor(Math.Abs(numerator), denominator);
        numerator /= gcd; denominator /= gcd;
        return denominator == 1 ? numerator.ToString() : numerator + "/" + denominator;
    }
    private static int GreatestCommonDivisor(int a, int b)
    {
        while (b != 0) { (a, b) = (b, a % b); }
        return a;
    }
}
