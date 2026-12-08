using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace BatchLauncher;

public partial class Form1
{
    private JsonObject ScientificSageNotebookQualificationEnvironment(string directory, JsonElement result,
        JsonObject environment)
    {
        if (result.GetProperty("recipeId").GetString() == "sage.notebook-handoff"
            && ScientificNotebookHistoryEvidence(directory)["state"]?.GetValue<string>() == "current")
            return new JsonObject { ["state"] = "current" };
        return environment;
    }

    private static IEnumerable<string> ScientificHistoryRoots()
    {
        // The former shared app root remains read-only. New Sage runs use the dedicated root.
        yield return Path.Combine(ScientificDataRoot, "runs");
        yield return Path.Combine(LegacyScientificDataRoot, "runs");
    }

    private static (string Directory, JsonElement Result) ScientificHistoryReadAt(
        string profileId, string root, string folderName)
    {
        if (!Regex.IsMatch(folderName, "^[0-9a-f]{32}$")) throw new InvalidOperationException("Invalid run folder.");
        var path = ScientificScopedFile(root, folderName + "/results.json");
        if (!File.Exists(path) || new FileInfo(path).Length > 1048576)
            throw new InvalidOperationException("Run result is missing or too large.");
        using var document = JsonDocument.Parse(File.ReadAllText(path));
        var result = document.RootElement;
        if (result.ValueKind != JsonValueKind.Object
            || !result.TryGetProperty("runId", out var runId)
            || !Regex.IsMatch(runId.GetString() ?? "", "^[0-9a-f]{32}$")
            || !result.TryGetProperty("profileId", out var profile)
            || (profile.GetString() != profileId
                && !(profileId == "sage-default" && profile.GetString() == "desktop-five"))
            || !result.TryGetProperty("runtimeId", out var runtime) || runtime.GetString() != "sage-wsl")
            throw new InvalidOperationException("Run is not Sage evidence for this profile.");
        var directory = Path.GetDirectoryName(path)!;
        if (result.TryGetProperty("runFingerprintSha256", out var fingerprint))
            ScientificRunFingerprint.Verify(directory, fingerprint.GetString() ?? "");
        if (result.TryGetProperty("sourceSnapshotSha256", out var snapshot))
            ScientificSourceSnapshot.Verify(directory, snapshot.GetString() ?? "");
        if (result.TryGetProperty("qualificationSha256", out _))
            ScientificQualificationRecords.Verify(directory, result);
        return (directory, result.Clone());
    }

    private static (string Directory, JsonElement Result) ScientificHistoryReadDirectory(string profileId, string folderName)
    {
        foreach (var root in ScientificHistoryRoots())
        {
            if (!Directory.Exists(Path.Combine(root, folderName))) continue;
            return ScientificHistoryReadAt(profileId, root, folderName);
        }
        throw new InvalidOperationException("Run folder is unavailable.");
    }

    private static (string Directory, JsonElement Result) ScientificHistoryFind(string profileId, string jobId)
    {
        if (!Regex.IsMatch(jobId, "^[0-9a-f]{32}$")) throw new InvalidOperationException("Invalid run ID.");
        foreach (var root in ScientificHistoryRoots())
        {
            if (!Directory.Exists(root)) continue;
            foreach (var folder in new DirectoryInfo(root).EnumerateDirectories()
                .Where(item => Regex.IsMatch(item.Name, "^[0-9a-f]{32}$")))
            {
                try
                {
                    var run = ScientificHistoryReadAt(profileId, root, folder.Name);
                    if (run.Result.GetProperty("runId").GetString() == jobId) return run;
                }
                catch (Exception exception) when (exception is IOException or InvalidDataException or JsonException
                    or InvalidOperationException or UnauthorizedAccessException or KeyNotFoundException)
                { Debug.WriteLine($"Skipping invalid Sage run: {exception.Message}"); }
            }
        }
        throw new InvalidOperationException("Sage run is unavailable in this profile.");
    }

    private JsonElement ScientificHistoryResult(string profileId, string jobId)
    {
        var (directory, result) = ScientificHistoryFind(profileId, jobId);
        if (!result.TryGetProperty("runFingerprintSha256", out _)) return result;
        var view = JsonNode.Parse(result.GetRawText())!.AsObject();
        if (result.GetProperty("recipeId").GetString() is "sage.exact.v1" or "sage.surface.v1" && result.GetProperty("state").GetString() == "succeeded")
            view["outputVerification"] = SageOutputArtifactStore.Verify(directory, jobId, result);
        var source = ScientificRunFingerprint.AssessSourceDrift(directory, ScientificSourceRoot, AppContext.BaseDirectory);
        view["sourceDrift"] = source;
        if (result.TryGetProperty("sourceSnapshotSha256", out var savedSnapshot))
            view["gitSourceDrift"] = ScientificSourceSnapshot.Assess(
                ScientificSourceSnapshot.Verify(directory, savedSnapshot.GetString() ?? ""));
        var environment = ScientificRunFingerprint.AssessEnvironmentDrift(directory, AppContext.BaseDirectory,
            ScientificReportPath(), ScientificSageDistro(), ScientificSageCurrentEvidence(90000));
        view["environmentDrift"] = environment;
        if (result.TryGetProperty("qualificationSha256", out _))
        {
            var records = ScientificQualificationRecords.Assess(
                ScientificQualificationRecords.Verify(directory, result), source,
                ScientificSageNotebookQualificationEnvironment(directory, result, environment));
            if (records.OfType<JsonObject>().Any(item => item["level"]?.GetValue<string>() is "L4" or "L5"))
            {
                var summary = ScientificQualificationSummary(profileId, "sage-wsl");
                var currentL3 = summary["currentRecords"]?.AsArray().OfType<JsonObject>()
                    .Where(item => item["level"]?.GetValue<string>() == "L3")
                    .Select(item => item["recordId"]?.GetValue<string>()).OfType<string>()
                    .ToHashSet(StringComparer.Ordinal) ?? new();
                var currentL4 = summary["currentRecords"]?.AsArray().OfType<JsonObject>()
                    .Where(item => item["level"]?.GetValue<string>() == "L4")
                    .Select(item => item["recordId"]?.GetValue<string>()).OfType<string>()
                    .ToHashSet(StringComparer.Ordinal) ?? new();
                ScientificQualificationRecords.AssessSageL4Dependencies(records, currentL3);
                ScientificQualificationRecords.AssessSageL5Dependencies(records, currentL4,
                    result.GetProperty("recipeId").GetString() == "sage.notebook-handoff"
                        ? ScientificNotebookHistoryEvidence(directory)["state"]?.GetValue<string>() : null);
            }
            view["qualifications"] = records;
        }
        if (result.GetProperty("recipeId").GetString() == "sage.notebook-handoff")
            view["notebookEvidence"] = ScientificNotebookHistoryEvidence(directory);
        return JsonSerializer.SerializeToElement(view, ScientificJson);
    }

    private static object ScientificHistoryList(string profileId)
    {
        var entries = new List<object>();
        foreach (var root in ScientificHistoryRoots())
        {
            if (!Directory.Exists(root)) continue;
            foreach (var folder in new DirectoryInfo(root).EnumerateDirectories()
                .Where(item => Regex.IsMatch(item.Name, "^[0-9a-f]{32}$"))
                .OrderByDescending(item => item.LastWriteTimeUtc).Take(500))
            {
                try
                {
                    var (directory, result) = ScientificHistoryReadAt(profileId, root, folder.Name);
                    entries.Add(new
                    {
                        jobId = result.GetProperty("runId").GetString(), runtimeId = "sage-wsl",
                        recipeId = result.GetProperty("recipeId").GetString(),
                        state = result.GetProperty("state").GetString(),
                        durationMs = result.TryGetProperty("durationMs", out var duration) ? duration.GetInt64() : 0,
                        finishedAtUtc = File.GetLastWriteTimeUtc(Path.Combine(directory, "results.json")),
                        artifactCount = result.TryGetProperty("artifacts", out var artifacts)
                            && artifacts.ValueKind == JsonValueKind.Array ? artifacts.GetArrayLength() : 0
                    });
                }
                catch (Exception exception) when (exception is IOException or InvalidDataException or JsonException
                    or InvalidOperationException or UnauthorizedAccessException or KeyNotFoundException)
                { Debug.WriteLine($"Skipping invalid Sage history entry: {exception.Message}"); }
            }
        }
        return entries;
    }

    private JsonObject ScientificQualificationSummary(string profileId, string runtimeId)
    {
        ScientificProviderRegistry.Get(runtimeId);
        var wslEvidence = ScientificSageCurrentEvidence(90000);
        var runs = new List<JsonObject>();
        var directories = new Dictionary<JsonObject, string>();
        foreach (var root in ScientificHistoryRoots())
        {
            if (!Directory.Exists(root)) continue;
            foreach (var folder in new DirectoryInfo(root).EnumerateDirectories()
                .Where(item => Regex.IsMatch(item.Name, "^[0-9a-f]{32}$"))
                .OrderByDescending(item => item.LastWriteTimeUtc))
            {
                try
                {
                    var (directory, result) = ScientificHistoryReadAt(profileId, root, folder.Name);
                    var run = new JsonObject
                    {
                        ["runId"] = result.GetProperty("runId").GetString(), ["runtimeId"] = runtimeId,
                        ["recipeId"] = result.GetProperty("recipeId").GetString(),
                        ["state"] = result.GetProperty("state").GetString(),
                        ["finishedAtUtc"] = File.GetLastWriteTimeUtc(Path.Combine(directory, "results.json")).ToString("O")
                    };
                    if (run["state"]?.GetValue<string>() == "succeeded"
                        && result.TryGetProperty("qualificationSha256", out _))
                    {
                        var source = ScientificRunFingerprint.AssessSourceDrift(directory, ScientificSourceRoot, AppContext.BaseDirectory);
                        var environment = ScientificRunFingerprint.AssessEnvironmentDrift(directory, AppContext.BaseDirectory,
                            ScientificReportPath(), ScientificSageDistro(), wslEvidence);
                        run["qualifications"] = ScientificQualificationRecords.Assess(
                            ScientificQualificationRecords.Verify(directory, result), source,
                            ScientificSageNotebookQualificationEnvironment(directory, result, environment));
                    }
                    runs.Add(run); directories.Add(run, directory);
                }
                catch (Exception exception) when (exception is IOException or InvalidDataException or JsonException
                    or InvalidOperationException or UnauthorizedAccessException or KeyNotFoundException)
                { Debug.WriteLine($"Skipping invalid Sage qualification: {exception.Message}"); }
            }
        }
        var currentL3 = runs.SelectMany(run => run["qualifications"]?.AsArray().OfType<JsonObject>() ?? [])
            .Where(item => item["status"]?.GetValue<string>() == "current" && item["level"]?.GetValue<string>() == "L3")
            .Select(item => item["recordId"]?.GetValue<string>()).OfType<string>().ToHashSet(StringComparer.Ordinal);
        foreach (var run in runs)
            if (run["qualifications"] is JsonArray records)
                ScientificQualificationRecords.AssessSageL4Dependencies(records, currentL3);
        var currentL4 = runs.SelectMany(run => run["qualifications"]?.AsArray().OfType<JsonObject>() ?? [])
            .Where(item => item["status"]?.GetValue<string>() == "current" && item["level"]?.GetValue<string>() == "L4")
            .Select(item => item["recordId"]?.GetValue<string>()).OfType<string>().ToHashSet(StringComparer.Ordinal);
        foreach (var run in runs)
            if (run["qualifications"] is JsonArray records
                && records.OfType<JsonObject>().Any(item => item["level"]?.GetValue<string>() == "L5"))
                ScientificQualificationRecords.AssessSageL5Dependencies(records, currentL4,
                    ScientificNotebookHistoryEvidence(directories[run])["state"]?.GetValue<string>());
        return ScientificQualificationRecords.Summarize(runtimeId, runs);
    }

    private static object ScientificHistoryOpen(string profileId, JsonElement request, string action)
    {
        var (directory, result) = ScientificHistoryFind(profileId, request.GetProperty("jobId").GetString() ?? "");
        string path;
        if (action == "history-open-log")
        {
            path = ScientificScopedFile(directory, "full.log");
            if (!File.Exists(path)) throw new InvalidOperationException("Full log is unavailable.");
        }
        else if (action is "history-reveal-artifact" or "history-open-artifact")
        {
            var relative = request.GetProperty("artifactPath").GetString() ?? "";
            path = ScientificArtifactFiles.ResolveRegistered(directory, result, relative);
        }
        else path = directory;
        if (action == "history-open-artifact")
        {
            if (Path.GetExtension(path).ToLowerInvariant() is not (".json" or ".ipynb" or ".txt" or ".log" or ".png"))
                throw new InvalidOperationException("This Sage artifact type cannot be opened directly.");
            Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
        }
        else
        {
            var executable = action == "history-open-log" ? "notepad.exe" : "explorer.exe";
            var start = new ProcessStartInfo(executable) { UseShellExecute = true };
            if (action == "history-reveal-artifact") start.ArgumentList.Add("/select,");
            start.ArgumentList.Add(path); Process.Start(start);
        }
        return new { path };
    }

    private static JsonObject ScientificHistoryTable(string profileId, JsonElement request, string action)
    {
        var jobId = request.GetProperty("jobId").GetString() ?? "";
        var (directory, result) = ScientificHistoryFind(profileId, jobId);
        if (result.GetProperty("recipeId").GetString() != "sage.exact.v1" || result.GetProperty("state").GetString() != "succeeded")
            throw new InvalidOperationException("Only successful exact Sage runs have saved tables.");
        var artifactId = request.TryGetProperty("artifactId", out var artifact) ? artifact.GetString() ?? "" : "result-table";
        var filter = request.TryGetProperty("filter", out var query) ? query.GetString() ?? "" : "";
        var sortColumn = request.TryGetProperty("sortColumn", out var column) && column.ValueKind == JsonValueKind.Number ? column.GetInt32() : (int?)null;
        var descending = request.TryGetProperty("descending", out var direction) && direction.ValueKind == JsonValueKind.True;
        if (action == "history-output-page")
            return SageOutputArtifactStore.ReadTablePage(directory, jobId, result, artifactId,
                request.TryGetProperty("page", out var page) ? page.GetInt32() : 0,
                request.TryGetProperty("pageSize", out var size) ? size.GetInt32() : 25,
                filter, sortColumn, descending);
        return SageOutputArtifactStore.ExportTable(directory, jobId, result, artifactId,
            request.GetProperty("format").GetString() ?? "", Path.Combine(ScientificDataRoot, "exports"),
            filter, sortColumn, descending);
    }
}
