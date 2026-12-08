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
if (args.Length > 0)
{
    var source = Path.GetFullPath(args[0]);
    var original = JsonNode.Parse(File.ReadAllText(Path.Combine(source, "results.json")))!.AsObject();
    var id = original["runId"]!.GetValue<string>();
    var directory = Path.Combine(Path.GetTempPath(), "sage-artifact-check-" + Guid.NewGuid().ToString("N"));
    Directory.CreateDirectory(Path.Combine(directory, "surface"));
    File.Copy(Path.Combine(source, "request.json"), Path.Combine(directory, "surface", "request.json"));
    File.Copy(Path.Combine(source, "results.json"), Path.Combine(directory, "surface", "results.json"));
    original["outputManifestSha256"] = SageOutputArtifactStore.WriteSurface(directory, id);
    var saved = Element(original);
    try { SageOutputArtifactStore.WriteSurface(directory, id); throw new Exception("Immutable surface artifact was overwritten."); }
    catch (IOException) { }
    if (SageOutputArtifactStore.Verify(directory, id, saved)["state"]!.GetValue<string>() != "current")
        throw new Exception("Cold surface verification failed.");
    File.AppendAllText(Path.Combine(directory, "views", "surface-geometry.json"), " ");
    var changed = SageOutputArtifactStore.Verify(directory, id, saved);
    if (changed["state"]!.GetValue<string>() != "invalid"
        || !changed["reasons"]!.ToJsonString().Contains("artifact-changed"))
        throw new Exception("Tampered geometry was reopened: " + changed);
    File.Delete(Path.Combine(directory, "views", "surface-geometry.json"));
    var missing = SageOutputArtifactStore.Verify(directory, id, saved);
    if (missing["state"]!.GetValue<string>() != "invalid"
        || !missing["reasons"]!.ToJsonString().Contains("missing-artifact"))
        throw new Exception("Missing geometry was reopened: " + missing);
    var legacy = SageOutputArtifactStore.Verify(Path.GetTempPath(), id, Element(original));
    if (legacy["state"]!.GetValue<string>() != "legacy") throw new Exception("Older run was not readable as legacy.");
    Console.WriteLine("PASS: immutable surface artifact and cold tamper rejection");
}
if (args.Length > 1)
{
    var source = Path.GetFullPath(args[1]);
    var original = JsonNode.Parse(File.ReadAllText(Path.Combine(source, "results.json")))!.AsObject();
    var id = original["runId"]!.GetValue<string>();
    var directory = Path.Combine(Path.GetTempPath(), "sage-exact-artifact-check-" + Guid.NewGuid().ToString("N"));
    Directory.CreateDirectory(Path.Combine(directory, "exact"));
    File.Copy(Path.Combine(source, "request.json"), Path.Combine(directory, "exact", "request.json"));
    File.Copy(Path.Combine(source, "results.json"), Path.Combine(directory, "exact", "results.json"));
    original["outputManifestSha256"] = SageOutputArtifactStore.WriteExact(directory, id);
    var saved = Element(original);
    var current = SageOutputArtifactStore.Verify(directory, id, saved);
    if (current["state"]!.GetValue<string>() != "current") throw new Exception("Cold exact verification failed: " + current);
    if (current["artifactCount"]!.GetValue<int>() != 3) throw new Exception("Polynomial plot artifact was not saved.");
    File.AppendAllText(Path.Combine(directory, "views", "polynomial-samples.json"), " ");
    if (SageOutputArtifactStore.Verify(directory, id, saved)["state"]!.GetValue<string>() != "invalid")
        throw new Exception("Tampered polynomial samples were reopened.");
    Console.WriteLine("PASS: immutable exact table/plot artifacts and cold tamper rejection");
}
if (args.Length > 2)
{
    var directory = Path.GetFullPath(args[2]);
    using var root = JsonDocument.Parse(File.ReadAllText(Path.Combine(directory, "results.json")));
    var id = root.RootElement.GetProperty("runId").GetString()!;
    var old = SageOutputArtifactStore.Verify(directory, id, root.RootElement);
    if (old["state"]!.GetValue<string>() != "current") throw new Exception("Older geometry view is not readable: " + old);
    Console.WriteLine("PASS: previous geometry artifact schema remains cold-readable");
}
