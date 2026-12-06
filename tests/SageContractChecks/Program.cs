using System.Text.Json;
using BatchLauncher;

static JsonElement Json(string value) => JsonDocument.Parse(value).RootElement.Clone();
static void Accept(string operation, string parameters)
{
    if (SageExactContract.Parse(operation, Json(parameters)).Operation != operation)
        throw new Exception("Typed Sage operation changed: " + operation);
}
static void Reject(string operation, string parameters, string code)
{
    try { SageExactContract.Parse(operation, Json(parameters)); }
    catch (InvalidOperationException error) when (error.Message.StartsWith(code + ":", StringComparison.Ordinal)) { return; }
    throw new Exception("Typed Sage request was not rejected with " + code + ": " + operation);
}

const string one = "{\"numerator\":\"1\",\"denominator\":\"1\"}";
Accept("rational.add", "{\"left\":" + one + ",\"right\":" + one + "}");
Reject("rational.add", "{\"left\":{\"numerator\":\"1\",\"denominator\":\"0\"},\"right\":" + one + "}", "zero-denominator");
Accept("polynomial.factor", "{\"coefficients\":[" + one + "," + one + "]}");
Reject("polynomial.factor", "{\"coefficients\":[" + one + ",{\"numerator\":\"0\",\"denominator\":\"1\"}]}", "invalid-polynomial");
Accept("matrix.solve", "{\"matrix\":[[" + one + "]],\"rhs\":[" + one + "]}");
Reject("matrix.solve", "{\"matrix\":[[" + one + "," + one + "]],\"rhs\":[" + one + "]}", "invalid-shape");
Accept("number-field.quadratic.inspect", "{\"radicand\":\"2\",\"primes\":[\"2\",\"3\",\"7\"]}");
Reject("number-field.quadratic.inspect", "{\"radicand\":\"__import__('os')\",\"primes\":[\"2\",\"3\",\"7\"]}", "invalid-exact-value");
Console.WriteLine("PASS: four typed Sage desktop requests and four diagnostic rejections");
