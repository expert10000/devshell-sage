using System.Text.Json;
using System.Text.Json.Nodes;
using BatchLauncher;

var fixture = JsonNode.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "minimal.json")))!.AsObject();
JsonElement Element(JsonNode value) => JsonSerializer.SerializeToElement(value);
void Reject(Action<JsonObject> change, string code)
{
    var value = (JsonObject)fixture.DeepClone();
    change(value);
    try { SageOutputManifest.Parse(Element(value)); }
    catch (InvalidOperationException error) when (error.Message.StartsWith(code + ":", StringComparison.Ordinal)) { return; }
    throw new Exception("Manifest did not reject " + code);
}

var parsed = SageOutputManifest.Parse(Element(fixture), fixture["runId"]!.GetValue<string>());
if (parsed.GetProperty("artifacts")[0].GetProperty("viewType").GetString() != "typed-result") throw new Exception("Valid manifest changed.");
try { SageOutputManifest.Parse(Element(fixture), new string('f', 32)); throw new Exception("Run identity accepted."); }
catch (InvalidOperationException error) when (error.Message.StartsWith("source-mismatch:", StringComparison.Ordinal)) { }
Reject(value => value["schemaVersion"] = 2, "unsupported-version");
Reject(value => value["artifacts"]![0]!["path"] = "../results.json", "unsafe-path");
Reject(value => value["artifacts"]![0]!["path"] = "exact/results.json\n", "unsafe-path");
Reject(value => value["artifacts"]!.AsArray().Add(value["artifacts"]![0]!.DeepClone()), "duplicate-artifact");
Reject(value => value["artifacts"]![0]!["bytes"] = 16_777_217, "limit-exceeded");
Reject(value => value["artifacts"]![0]!["preview"]!["pageSize"] = 101, "limit-exceeded");
Reject(value => value["artifacts"]![0]!["itemCount"] = 2, "limit-exceeded");
Reject(value => value["artifacts"]![0]!["sha256"] = new string('c', 64), "source-mismatch");
Reject(value => value["extra"] = true, "invalid-manifest");
Reject(value => value["artifacts"]![0]!["mediaType"] = new JsonArray("application/json"), "invalid-manifest");
Console.WriteLine("PASS: Sage output manifest C# shape and 10 rejection checks");
