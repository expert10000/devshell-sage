using System.Security.Cryptography;
using System.Text.Json.Nodes;

namespace BatchLauncher;

public static partial class ScientificQualificationRecords
{
    private static readonly (string Id, string Capability, string Operation, string Expected)[] SageExactCases =
    {
        ("rational-positive", "math.rational.add", "rational.add", "succeeded"),
        ("rational-signed-positive", "math.rational.add", "rational.add", "succeeded"),
        ("rational-rejection", "math.rational.add", "rational.add", "zero-denominator"),
        ("polynomial-positive", "math.polynomial.factor", "polynomial.factor", "succeeded"),
        ("polynomial-repeated-positive", "math.polynomial.factor", "polynomial.factor", "succeeded"),
        ("polynomial-rejection", "math.polynomial.factor", "polynomial.factor", "invalid-exact-value"),
        ("matrix-positive", "math.matrix.solve", "matrix.solve", "succeeded"),
        ("matrix-rational-positive", "math.matrix.solve", "matrix.solve", "succeeded"),
        ("matrix-rejection", "math.matrix.solve", "matrix.solve", "singular-matrix"),
        ("field-positive", "math.number-field.quadratic", "number-field.quadratic.inspect", "succeeded"),
        ("field-rejection", "math.number-field.quadratic", "number-field.quadratic.inspect", "non-squarefree-field"),
        ("prime-rejection", "math.number-field.quadratic", "number-field.quadratic.inspect", "invalid-prime")
    };

    private static string SageFileHash(string path) =>
        Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(path))).ToLowerInvariant();

    private static bool SageExactPositive(string id, JsonNode? value)
    {
        if (value is not JsonObject) return false;
        if (id == "rational-positive")
            return value["sum"]?["numerator"]?.GetValue<string>() == "1"
                && value["sum"]?["denominator"]?.GetValue<string>() == "2";
        if (id == "rational-signed-positive")
            return value["left"]?["numerator"]?.GetValue<string>() == "-7"
                && value["left"]?["denominator"]?.GetValue<string>() == "12"
                && value["right"]?["numerator"]?.GetValue<string>() == "5"
                && value["right"]?["denominator"]?.GetValue<string>() == "8"
                && value["sum"]?["numerator"]?.GetValue<string>() == "1"
                && value["sum"]?["denominator"]?.GetValue<string>() == "24";
        if (id == "polynomial-positive")
            return value["verified"]?.GetValue<bool>() == true
                && value["factors"] is JsonArray factors && factors.Count == 2;
        if (id == "polynomial-repeated-positive")
            return value["verified"]?.GetValue<bool>() == true
                && value["coefficients"] is JsonArray polynomial && polynomial.Count == 3
                && polynomial[0]?["numerator"]?.GetValue<string>() == "1"
                && polynomial[1]?["numerator"]?.GetValue<string>() == "-2"
                && polynomial[2]?["numerator"]?.GetValue<string>() == "1"
                && value["factors"] is JsonArray repeated && repeated.Count == 1
                && repeated[0]?["multiplicity"]?.GetValue<int>() == 2;
        if (id == "matrix-positive")
            return value["verified"]?.GetValue<bool>() == true
                && value["solution"] is JsonArray solution && solution.Count == 2
                && solution[0]?["numerator"]?.GetValue<string>() == "2"
                && solution[1]?["numerator"]?.GetValue<string>() == "1"
                && solution.All(item => item?["denominator"]?.GetValue<string>() == "1");
        if (id == "matrix-rational-positive")
            return value["verified"]?.GetValue<bool>() == true
                && value["solution"] is JsonArray rational && rational.Count == 3
                && rational[0]?["numerator"]?.GetValue<string>() == "1"
                && rational[0]?["denominator"]?.GetValue<string>() == "2"
                && rational[1]?["numerator"]?.GetValue<string>() == "-1"
                && rational[1]?["denominator"]?.GetValue<string>() == "3"
                && rational[2]?["numerator"]?.GetValue<string>() == "2"
                && rational[2]?["denominator"]?.GetValue<string>() == "1";
        return id == "field-positive" && value["verified"]?.GetValue<bool>() == true
            && value["radicand"]?.GetValue<string>() == "2"
            && value["degree"]?.GetValue<int>() == 2
            && value["discriminant"]?.GetValue<string>() == "8"
            && value["galoisOrder"]?.GetValue<int>() == 2
            && value["splitting"] is JsonArray splitting && splitting.Count == 3
            && splitting[0]?["prime"]?.GetValue<string>() == "2"
            && splitting[1]?["prime"]?.GetValue<string>() == "3"
            && splitting[2]?["prime"]?.GetValue<string>() == "7"
            && splitting[0]?["factors"] is JsonArray ramified && ramified.Count == 1
            && splitting[1]?["factors"] is JsonArray inert && inert.Count == 1
            && splitting[2]?["factors"] is JsonArray split && split.Count == 2;
    }

    private static string? SageExactHash(string directory, JsonObject result, string capabilityId)
    {
        try
        {
            if (!SageExactCases.Any(item => item.Capability == capabilityId)
                || result["runtimeId"]?.GetValue<string>() != "sage-wsl"
                || result["recipeId"]?.GetValue<string>() != "sage.qualify-exact"
                || result["state"]?.GetValue<string>() != "succeeded"
                || result["sageExactEvidence"] is not JsonObject evidence
                || evidence["suiteId"]?.GetValue<string>() != "sage-exact-qualification-v2"
                || evidence["fixtureRevision"]?.GetValue<int>() != 2
                || evidence["verdict"]?.GetValue<string>() != "passed"
                || evidence["cases"] is not JsonArray cases || cases.Count != SageExactCases.Length
                || evidence["workerSha256"]?.GetValue<string>() is not { Length: 64 } workerHash
                || result["versions"]?["sage"]?.GetValue<string>() is not { Length: > 0 }
                || result["validatedCapabilities"] is not JsonArray capabilities
                || !SageExactCases.Select(item => item.Capability).Distinct(StringComparer.Ordinal)
                    .All(capability => capabilities.Any(item => item?.GetValue<string>() == capability))) return null;
            for (var index = 0; index < SageExactCases.Length; index++)
            {
                var (id, capability, operation, expected) = SageExactCases[index];
                if (cases[index] is not JsonObject entry) return null;
                if (entry["caseId"]?.GetValue<string>() != id
                    || entry["capabilityId"]?.GetValue<string>() != capability
                    || entry["operation"]?.GetValue<string>() != operation
                    || entry["expected"]?.GetValue<string>() != expected
                    || entry["state"]?.GetValue<string>() != (expected == "succeeded" ? "succeeded" : "failed")
                    || entry["workerSha256"]?.GetValue<string>() != workerHash
                    || entry["requestPath"]?.GetValue<string>() != $"cases/{id}/worker-request.json"
                    || entry["resultPath"]?.GetValue<string>() != $"cases/{id}/results.json") return null;
                var requestPath = Path.Combine(directory, "cases", id, "worker-request.json");
                var resultPath = Path.Combine(directory, "cases", id, "results.json");
                if (!File.Exists(requestPath) || !File.Exists(resultPath)
                    || new FileInfo(requestPath).Length > 65536 || new FileInfo(resultPath).Length > 262144
                    || SageFileHash(requestPath) != entry["requestSha256"]?.GetValue<string>()
                    || SageFileHash(resultPath) != entry["resultSha256"]?.GetValue<string>()) return null;
                if (JsonNode.Parse(File.ReadAllText(requestPath)) is not JsonObject request
                    || JsonNode.Parse(File.ReadAllText(resultPath)) is not JsonObject child) return null;
                if (request["runtimeId"]?.GetValue<string>() != "sage-wsl"
                    || request["recipeId"]?.GetValue<string>() != "sage.exact.v1"
                    || request["operation"]?.GetValue<string>() != operation
                    || child["runId"]?.GetValue<string>() != request["runId"]?.GetValue<string>()
                    || child["operation"]?.GetValue<string>() != operation
                    || child["state"]?.GetValue<string>() != entry["state"]?.GetValue<string>()
                    || child["provenance"]?["requestSha256"]?.GetValue<string>() != entry["requestSha256"]?.GetValue<string>()
                    || child["provenance"]?["workerSha256"]?.GetValue<string>() != workerHash
                    || child["artifacts"] is not JsonArray artifacts || artifacts.Count != 0) return null;
                if (expected == "succeeded")
                {
                    if (child["exitCode"]?.GetValue<int>() != 0 || !SageExactPositive(id, child["result"])) return null;
                }
                else if (child["result"] != null || child["exitCode"]?.GetValue<int>() != 2
                    || child["diagnostics"] is not JsonArray diagnostics || diagnostics.Count != 1
                    || diagnostics[0]?["code"]?.GetValue<string>() != expected) return null;
            }
            return Digest(evidence.ToJsonString() + "|" + capabilityId);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException
            or ArgumentException or System.Text.Json.JsonException)
        {
            return null;
        }
    }

    private static string? SageReproHash(string directory, JsonObject result, string capabilityId)
    {
        try
        {
            if (!SageExactCases.Any(item => item.Capability == capabilityId)
                || result["runtimeId"]?.GetValue<string>() != "sage-wsl"
                || result["recipeId"]?.GetValue<string>() != "sage.reproduce-exact"
                || result["state"]?.GetValue<string>() != "succeeded"
                || result["sageReproducibilityEvidence"] is not JsonObject evidence
                || evidence["verdict"]?.GetValue<string>() != "reproduced"
                || evidence["qualificationLevel"]?.GetValue<string>() != "candidate-L4"
                || evidence["caseCount"]?.GetValue<int>() != SageExactCases.Length
                || evidence["recordPath"]?.GetValue<string>() != "reproducibility.json"
                || evidence["lowerQualification"]?["records"] is not JsonArray lower
                || lower.Count != 4
                || lower.Select(item => item?["capabilityId"]?.GetValue<string>())
                    .OrderBy(item => item, StringComparer.Ordinal)
                    .SequenceEqual(SageExactCases.Select(item => item.Capability).Distinct(StringComparer.Ordinal)
                        .OrderBy(item => item, StringComparer.Ordinal)) == false
                || lower.Any(item => item?["recordId"]?.GetValue<string>() is not { Length: 64 })
                || result["validatedCapabilities"] is not JsonArray capabilities
                || !lower.All(item => capabilities.Any(value => value?.GetValue<string>() == item?["capabilityId"]?.GetValue<string>())))
                return null;
            var requestPath = Path.Combine(directory, "request.json");
            var recordPath = Path.Combine(directory, "reproducibility.json");
            var sealPath = recordPath + ".sha256";
            if (!File.Exists(requestPath) || !File.Exists(recordPath) || !File.Exists(sealPath)
                || new FileInfo(requestPath).Length > 65536 || new FileInfo(recordPath).Length > 1048576
                || new FileInfo(sealPath).Length > 128
                || new[] { requestPath, recordPath, sealPath }.Any(path =>
                    File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint))) return null;
            var recordHash = SageFileHash(recordPath);
            if (recordHash != evidence["recordSha256"]?.GetValue<string>()
                || File.ReadAllText(sealPath).Trim() != recordHash) return null;
            var request = JsonNode.Parse(File.ReadAllText(requestPath)) as JsonObject;
            var record = JsonNode.Parse(File.ReadAllText(recordPath)) as JsonObject;
            if (request?["runId"]?.GetValue<string>() != result["runId"]?.GetValue<string>()
                || request?["parameters"]?["lowerQualification"]?.ToJsonString() != evidence["lowerQualification"]?.ToJsonString()
                || record?["kind"]?.GetValue<string>() != "sage.exact-reproducibility-candidate"
                || record["qualificationLevel"]?.GetValue<string>() != "candidate-L4"
                || record["certified"]?.GetValue<bool>() != false
                || record["caseCount"]?.GetValue<int>() != SageExactCases.Length
                || record["sourceCommit"]?.GetValue<string>() != evidence["sourceCommit"]?.GetValue<string>()
                || record["normalizedCasesSha256"]?.GetValue<string>() != evidence["normalizedCasesSha256"]?.GetValue<string>()
                || record["sageVersion"]?.GetValue<string>() != result["versions"]?["sage"]?.GetValue<string>()
                || record["runs"] is not JsonArray runs || runs.Count != 2
                || evidence["runs"] is not JsonArray reported || reported.Count != 2) return null;
            var ids = new HashSet<string>(StringComparer.Ordinal);
            for (var index = 0; index < 2; index++)
            {
                var name = index == 0 ? "first" : "second";
                var childDirectory = Path.Combine(directory, name);
                var childResultPath = Path.Combine(childDirectory, "results.json");
                if (!Directory.Exists(childDirectory) || !File.Exists(childResultPath)
                    || File.GetAttributes(childDirectory).HasFlag(FileAttributes.ReparsePoint)
                    || File.GetAttributes(childResultPath).HasFlag(FileAttributes.ReparsePoint)
                    || new FileInfo(childResultPath).Length > 1048576) return null;
                var child = JsonNode.Parse(File.ReadAllText(childResultPath)) as JsonObject;
                var runId = runs[index]?["runId"]?.GetValue<string>();
                var hash = SageFileHash(childResultPath);
                if (child == null || runId is not { Length: 32 } || !ids.Add(runId)
                    || child["runId"]?.GetValue<string>() != runId
                    || child["versions"]?["sage"]?.GetValue<string>() != record["sageVersion"]?.GetValue<string>()
                    || runs[index]?["directory"]?.GetValue<string>() != Path.GetFullPath(childDirectory)
                    || runs[index]?["resultSha256"]?.GetValue<string>() != hash
                    || reported[index]?["runId"]?.GetValue<string>() != runId
                    || reported[index]?["resultSha256"]?.GetValue<string>() != hash
                    || SageExactHash(childDirectory, child, capabilityId) == null) return null;
            }
            return Digest(evidence.ToJsonString() + "|" + recordHash + "|" + capabilityId);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException
            or ArgumentException or System.Text.Json.JsonException)
        {
            return null;
        }
    }

    private static string? SageConsumerHash(string directory, JsonObject result)
    {
        if (result["sageConsumerEvidence"]?["capabilityId"]?.GetValue<string>() is
            "math.polynomial.factor" or "math.matrix.solve")
            return SageAdditionalConsumerHash(directory, result);
        try
        {
            if (result["runtimeId"]?.GetValue<string>() != "sage-wsl"
                || result["recipeId"]?.GetValue<string>() != "sage.notebook-handoff"
                || result["state"]?.GetValue<string>() != "succeeded"
                || result["sageConsumerEvidence"] is not JsonObject evidence
                || evidence["verdict"]?.GetValue<string>() != "verified-typed-handoff"
                || evidence["lowerQualification"]?["records"] is not JsonArray lower || lower.Count != 1
                || lower[0]?["capabilityId"]?.GetValue<string>() != "math.rational.add"
                || lower[0]?["recordId"]?.GetValue<string>() is not { Length: 64 }) return null;
            var handoff = Path.Combine(directory, "handoff");
            var recordPath = Path.Combine(handoff, "results.json");
            var sealPath = recordPath + ".sha256";
            if (!File.Exists(recordPath) || !File.Exists(sealPath)
                || new FileInfo(recordPath).Length > 1048576 || new FileInfo(sealPath).Length > 128
                || SageFileHash(recordPath) != evidence["notebookRecordSha256"]?.GetValue<string>()
                || File.ReadAllText(sealPath).Trim() != SageFileHash(recordPath)) return null;
            var record = JsonNode.Parse(File.ReadAllText(recordPath)) as JsonObject;
            if (record?["kind"]?.GetValue<string>() != "sage.jupyter.typed-handoff.v1"
                || record["operation"]?.GetValue<string>() != "rational.add"
                || record["state"]?.GetValue<string>() != "succeeded"
                || record["runId"]?.GetValue<string>() != result["runId"]?.GetValue<string>()
                || record["sageRunId"]?.GetValue<string>() != evidence["sageRunId"]?.GetValue<string>()
                || record["result"]?["type"]?.GetValue<string>() != "rational"
                || record["result"]?["numerator"]?.GetValue<string>() != "1"
                || record["result"]?["denominator"]?.GetValue<string>() != "2"
                || record["hashes"]?["executed.ipynb"]?.GetValue<string>() != evidence["executedNotebookSha256"]?.GetValue<string>())
                return null;
            foreach (var name in new[] { "sage-result.json", "sage-request.json", "source.ipynb",
                "executed.ipynb", "kernels/sage-handoff/kernel.json" })
            {
                var path = Path.Combine(handoff, name.Replace('/', Path.DirectorySeparatorChar));
                if (!File.Exists(path) || new FileInfo(path).Length > 2097152
                    || File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint)
                    || SageFileHash(path) != record["hashes"]?[name]?.GetValue<string>()) return null;
            }
            var copied = JsonNode.Parse(File.ReadAllText(Path.Combine(handoff, "sage-result.json"))) as JsonObject;
            var requestPath = Path.Combine(handoff, "sage-request.json");
            var request = JsonNode.Parse(File.ReadAllText(requestPath)) as JsonObject;
            if (copied == null || request == null
                || copied["runId"]?.GetValue<string>() != evidence["sageRunId"]?.GetValue<string>()
                || SageFileHash(Path.Combine(handoff, "sage-result.json")) != evidence["sageResultSha256"]?.GetValue<string>()
                || copied?["provenance"]?["requestSha256"]?.GetValue<string>() != SageFileHash(requestPath)
                || copied?["result"]?["sum"]?["numerator"]?.GetValue<string>() != "1"
                || copied?["result"]?["sum"]?["denominator"]?.GetValue<string>() != "2"
                || request?["operation"]?.GetValue<string>() != "rational.add"
                || request?["runId"]?.GetValue<string>() != evidence["sageRunId"]?.GetValue<string>()
                || request?["parameters"]?["left"]?["numerator"]?.GetValue<string>() != "1"
                || request?["parameters"]?["left"]?["denominator"]?.GetValue<string>() != "3"
                || request?["parameters"]?["right"]?["numerator"]?.GetValue<string>() != "1"
                || request?["parameters"]?["right"]?["denominator"]?.GetValue<string>() != "6") return null;
            return Digest(evidence.ToJsonString() + "|" + SageFileHash(recordPath));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException
            or ArgumentException or System.Text.Json.JsonException)
        {
            return null;
        }
    }

    private static string? SageAdditionalConsumerHash(string directory, JsonObject result)
    {
        try
        {
            var evidence = result["sageConsumerEvidence"] as JsonObject;
            var operation = evidence?["operation"]?.GetValue<string>();
            var capability = evidence?["capabilityId"]?.GetValue<string>();
            var (resultType, notebookVersion) = operation switch
            {
                "polynomial.factor" when capability == "math.polynomial.factor" => ("polynomial", 2),
                "matrix.solve" when capability == "math.matrix.solve" => ("matrix-solution", 3),
                _ => ((string?)null, 0)
            };
            if (resultType == null || result["runtimeId"]?.GetValue<string>() != "sage-wsl"
                || result["recipeId"]?.GetValue<string>() != "sage.notebook-handoff"
                || result["state"]?.GetValue<string>() != "succeeded"
                || evidence?["verdict"]?.GetValue<string>() != "verified-typed-handoff"
                || evidence["lowerQualification"]?["records"] is not JsonArray lower || lower.Count != 1
                || lower[0]?["capabilityId"]?.GetValue<string>() != capability
                || lower[0]?["recordId"]?.GetValue<string>() is not { Length: 64 }) return null;
            var handoff = Path.Combine(directory, "handoff");
            var recordPath = Path.Combine(handoff, "results.json");
            var sealPath = recordPath + ".sha256";
            if (!File.Exists(recordPath) || !File.Exists(sealPath)
                || new FileInfo(recordPath).Length > 1048576 || new FileInfo(sealPath).Length > 128
                || SageFileHash(recordPath) != evidence["notebookRecordSha256"]?.GetValue<string>()
                || File.ReadAllText(sealPath).Trim() != SageFileHash(recordPath)) return null;
            var record = JsonNode.Parse(File.ReadAllText(recordPath)) as JsonObject;
            if (record?["kind"]?.GetValue<string>() != $"sage.jupyter.typed-handoff.v{notebookVersion}"
                || record["schemaVersion"]?.GetValue<int>() != notebookVersion
                || record["operation"]?.GetValue<string>() != operation
                || record["state"]?.GetValue<string>() != "succeeded"
                || record["runId"]?.GetValue<string>() != result["runId"]?.GetValue<string>()
                || record["sageRunId"]?.GetValue<string>() != evidence["sageRunId"]?.GetValue<string>()
                || record["result"]?["type"]?.GetValue<string>() != resultType
                || record["hashes"]?["executed.ipynb"]?.GetValue<string>() != evidence["executedNotebookSha256"]?.GetValue<string>())
                return null;
            foreach (var name in new[] { "sage-result.json", "sage-request.json", "source.ipynb",
                "executed.ipynb", "kernels/sage-handoff/kernel.json" })
            {
                var path = Path.Combine(handoff, name.Replace('/', Path.DirectorySeparatorChar));
                if (!File.Exists(path) || new FileInfo(path).Length > 2097152
                    || File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint)
                    || SageFileHash(path) != record["hashes"]?[name]?.GetValue<string>()) return null;
            }
            var copied = JsonNode.Parse(File.ReadAllText(Path.Combine(handoff, "sage-result.json"))) as JsonObject;
            var requestPath = Path.Combine(handoff, "sage-request.json");
            var request = JsonNode.Parse(File.ReadAllText(requestPath)) as JsonObject;
            if (copied?["runId"]?.GetValue<string>() != evidence["sageRunId"]?.GetValue<string>()
                || copied["operation"]?.GetValue<string>() != operation
                || copied["state"]?.GetValue<string>() != "succeeded"
                || copied["result"]?["verified"]?.GetValue<bool>() != true
                || SageFileHash(Path.Combine(handoff, "sage-result.json")) != evidence["sageResultSha256"]?.GetValue<string>()
                || copied["provenance"]?["requestSha256"]?.GetValue<string>() != SageFileHash(requestPath)
                || request["operation"]?.GetValue<string>() != operation
                || request["runId"]?.GetValue<string>() != evidence["sageRunId"]?.GetValue<string>()) return null;
            return Digest(evidence.ToJsonString() + "|" + SageFileHash(recordPath));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException
            or ArgumentException or System.Text.Json.JsonException) { return null; }
    }
}
