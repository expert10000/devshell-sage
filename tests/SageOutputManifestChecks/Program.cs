using System.Security.Cryptography;
using System.Text;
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
    if (current["artifactCount"]!.GetValue<int>() != 4) throw new Exception("Polynomial plot and dense grid were not saved.");
    var gridFirst = SageOutputArtifactStore.ReadTablePage(directory, id, saved, "polynomial-grid", 0, 100);
    var gridMiddle = SageOutputArtifactStore.ReadTablePage(directory, id, saved, "polynomial-grid", 5, 100);
    var gridLast = SageOutputArtifactStore.ReadTablePage(directory, id, saved, "polynomial-grid", 10, 100);
    if (gridFirst["rowCount"]!.GetValue<int>() != 1025 || gridFirst["pageCount"]!.GetValue<int>() != 11
        || gridFirst["rows"]![0]![0]!.GetValue<string>() != "-8"
        || gridMiddle["rows"]![12]![0]!.GetValue<string>() != "0"
        || gridLast["rows"]!.AsArray().Count != 25 || gridLast["rows"]![24]![0]!.GetValue<string>() != "8")
        throw new Exception("Dense exact grid did not page from first through final row.");
    var first = SageOutputArtifactStore.ReadTablePage(directory, id, saved, "polynomial-samples", 0, 12);
    var last = SageOutputArtifactStore.ReadTablePage(directory, id, saved, "polynomial-samples", 2, 12);
    if (first["rowCount"]!.GetValue<int>() != 33 || first["rows"]!.AsArray().Count != 12
        || last["rows"]!.AsArray().Count != 9 || last["pageCount"]!.GetValue<int>() != 3)
        throw new Exception("Saved polynomial samples did not page exactly.");
    var filtered = SageOutputArtifactStore.ReadTablePage(directory, id, saved, "polynomial-samples", 0, 12, "-4");
    if (filtered["rowCount"]!.GetValue<int>() < 1) throw new Exception("Literal table filter lost exact samples.");
    var sorted = SageOutputArtifactStore.ReadTablePage(directory, id, saved, "polynomial-samples", 0, 12, "", 0, true);
    if (sorted["rows"]![0]![0]!.GetValue<string>() != "4") throw new Exception("Rational table sort changed exact order.");
    var exportRoot = Path.Combine(directory, "export-check");
    var csv = SageOutputArtifactStore.ExportTable(directory, id, saved, "polynomial-samples", "csv", exportRoot);
    var tsv = SageOutputArtifactStore.ExportTable(directory, id, saved, "polynomial-samples", "tsv", exportRoot);
    var gridCsv = SageOutputArtifactStore.ExportTable(directory, id, saved, "polynomial-grid", "csv", exportRoot);
    if (File.ReadAllLines(csv["path"]!.GetValue<string>()).Length != 34
        || File.ReadAllLines(tsv["path"]!.GetValue<string>()).Length != 34
        || File.ReadAllLines(gridCsv["path"]!.GetValue<string>()).Length != 1026
        || !File.ReadAllText(csv["path"]!.GetValue<string>()).Contains("\"-15/4\"", StringComparison.Ordinal)
        || !File.Exists(csv["provenancePath"]!.GetValue<string>()))
        throw new Exception("Exact CSV/TSV export or provenance is incomplete.");
    var viewPath = Path.Combine(directory, "views", "polynomial-grid.json");
    var intact = File.ReadAllBytes(viewPath);
    void RejectColdPage(string expected)
    {
        try { SageOutputArtifactStore.ReadTablePage(directory, id, saved, "polynomial-grid", 0, 100); }
        catch (InvalidDataException error) when (error.Message.Contains(expected, StringComparison.Ordinal)) { return; }
        throw new Exception("Cold page accepted a " + expected + " artifact.");
    }
    File.AppendAllText(viewPath, " "); RejectColdPage("artifact-changed");
    File.Delete(viewPath); RejectColdPage("missing-artifact");
    File.WriteAllBytes(viewPath, new byte[SageOutputManifest.MaxArtifactBytes + 1]); RejectColdPage("limit-exceeded");
    try { SageOutputArtifactStore.ExportTable(directory, id, saved, "polynomial-grid", "csv", exportRoot); throw new Exception("Cold export accepted oversized artifact."); }
    catch (InvalidDataException error) when (error.Message.Contains("limit-exceeded", StringComparison.Ordinal)) { }
    File.WriteAllBytes(viewPath, intact);
    var changedGrid = JsonNode.Parse(intact)!.AsObject();
    changedGrid["rows"]![0]![1] = "999";
    var changedBytes = Encoding.UTF8.GetBytes(changedGrid.ToJsonString() + "\n");
    File.WriteAllBytes(viewPath, changedBytes);
    var manifestPath = Path.Combine(directory, SageOutputArtifactStore.ManifestName);
    var changedManifest = JsonNode.Parse(File.ReadAllText(manifestPath))!.AsObject();
    var descriptor = changedManifest["artifacts"]!.AsArray().Last()!.AsObject();
    descriptor["bytes"] = changedBytes.Length;
    descriptor["sha256"] = Convert.ToHexString(SHA256.HashData(changedBytes)).ToLowerInvariant();
    var manifestBytes = Encoding.UTF8.GetBytes(changedManifest.ToJsonString() + "\n");
    File.WriteAllBytes(manifestPath, manifestBytes);
    var forgedRoot = (JsonObject)original.DeepClone();
    forgedRoot["outputManifestSha256"] = Convert.ToHexString(SHA256.HashData(manifestBytes)).ToLowerInvariant();
    try { SageOutputArtifactStore.ReadTablePage(directory, id, Element(forgedRoot), "polynomial-grid", 0, 100); throw new Exception("Forged grid was accepted."); }
    catch (InvalidDataException error) when (error.Message.Contains("view-mismatch", StringComparison.Ordinal)) { }
    var priorDirectory = Path.GetDirectoryName(source)!;
    using var priorDocument = JsonDocument.Parse(File.ReadAllText(Path.Combine(priorDirectory, "results.json")));
    var prior = priorDocument.RootElement;
    if (SageOutputArtifactStore.Verify(priorDirectory, prior.GetProperty("runId").GetString()!, prior)["state"]!.GetValue<string>() != "current")
        throw new Exception("A previously saved polynomial manifest no longer verifies.");
    Console.WriteLine("PASS: 1,025-row paging/export, prior manifest, and cold missing/changed/oversized/forged rejection");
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
