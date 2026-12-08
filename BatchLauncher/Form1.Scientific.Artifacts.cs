using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace BatchLauncher;

public partial class Form1
{
    private readonly CancellationTokenSource _scientificLifetime = new();
    private static string ScientificHash(string path) => ScientificArtifactFiles.Hash(path);

    private void ScientificWriteRequest(ScientificJob job, JsonElement? parameters,
        JsonObject? input = null, string? output = null, JsonArray? additionalInputs = null,
        JsonArray? additionalOutputs = null, int timeoutSeconds = 120, string? rerunOf = null)
    {
        if (job.RuntimeId != "sage-wsl") throw new InvalidOperationException("Sage provider required.");
        var request = new JsonObject
        {
            ["schemaVersion"] = 1, ["runId"] = job.Id, ["profileId"] = job.ProfileId,
            ["runtimeId"] = job.RuntimeId, ["recipeId"] = job.RecipeId, ["operation"] = job.RecipeId,
            ["parameters"] = parameters is { ValueKind: JsonValueKind.Object } value
                ? JsonNode.Parse(value.GetRawText()) : new JsonObject(),
            ["workingDirectory"] = job.Directory, ["timeoutSeconds"] = timeoutSeconds,
            ["inputArtifacts"] = additionalInputs?.DeepClone() ?? new JsonArray(),
            ["outputArtifacts"] = additionalOutputs?.DeepClone() ?? new JsonArray(),
            ["provenance"] = new JsonObject
            {
                ["inputPolicy"] = "Bounded typed exact arithmetic only",
                ["transport"] = "Argv-owned Sage command and saved JSON request"
            }
        };
        if (rerunOf != null) request["rerunOf"] = rerunOf;
        var json = request.ToJsonString(ScientificJson);
        job.FingerprintComponents ??= ScientificRunFingerprint.Capture(job.RuntimeId, job.ProfileId,
            ScientificSourceRoot, AppContext.BaseDirectory, ScientificReportPath(), ScientificSageDistro(), job.RecipeId);
        job.SourceSnapshot ??= ScientificSourceSnapshot.Capture(ScientificSourceRoot);
        job.Request = JsonSerializer.SerializeToElement(request, ScientificJson);
        File.WriteAllText(Path.Combine(job.Directory, "request.json"), json, new UTF8Encoding(false));
        File.WriteAllText(Path.Combine(job.Directory, "invocation.json"), json, new UTF8Encoding(false));
    }

    private void ScientificFinish(ScientificJob job)
    {
        var path = ScientificScopedFile(job.Directory, "results.json");
        var result = File.Exists(path) && new FileInfo(path).Length <= 1048576
            ? JsonNode.Parse(File.ReadAllText(path)) as JsonObject ?? new JsonObject() : new JsonObject();
        var diagnostics = result["diagnostics"] as JsonArray ?? new JsonArray();
        result["diagnostics"] = diagnostics;
        if (job.Error != null) diagnostics.Add(new JsonObject { ["severity"] = "error", ["message"] = job.Error });
        result["schemaVersion"] = 1; result["runId"] = job.Id; result["profileId"] = job.ProfileId;
        result["runtimeId"] = job.RuntimeId; result["recipeId"] = job.RecipeId;
        result["operation"] ??= job.RecipeId;
        result["state"] = job.State;
        result["exitCode"] = job.State is "cancelled" or "timed-out" ? null : job.State == "succeeded" ? 0 : job.ExitCode is > 0 ? job.ExitCode : 1;
        result["durationMs"] = job.DurationMs; result["stage"] = job.Stage;
        result["logReference"] = "full.log";
        result["versions"] ??= new JsonObject();
        result["inputArtifacts"] = job.Request is { } saved
            ? JsonNode.Parse(saved.GetRawText())?["inputArtifacts"]?.DeepClone() ?? new JsonArray() : new JsonArray();
        result["provenance"] ??= job.Request is { } invocation
            ? JsonNode.Parse(invocation.GetRawText())?["provenance"]?.DeepClone() ?? new JsonObject() : new JsonObject();
        result["steps"] = JsonSerializer.SerializeToNode(job.Steps, ScientificJson);
        result["artifacts"] ??= new JsonArray();
        if (job.State != "succeeded") result["validatedCapabilities"] = new JsonArray();
        else result["validatedCapabilities"] ??= new JsonArray();
        var fingerprint = ScientificRunFingerprint.Save(job.Directory,
            job.FingerprintComponents ?? ScientificRunFingerprint.Capture(job.RuntimeId, job.ProfileId,
                ScientificSourceRoot, AppContext.BaseDirectory, recipeId: job.RecipeId), job.ExecutedFiles);
        result["runFingerprintSha256"] = fingerprint;
        result["runFingerprintReference"] = "fingerprint.json";
        var snapshotHash = ScientificSourceSnapshot.Save(job.Directory,
            job.SourceSnapshot ?? ScientificSourceSnapshot.Capture(ScientificSourceRoot));
        result["sourceSnapshotSha256"] = snapshotHash;
        result["sourceSnapshotReference"] = "source-snapshot.json";
        var sourceState = ScientificSourceSnapshot.Assess(ScientificSourceSnapshot.Verify(job.Directory, snapshotHash));
        if (job.State == "succeeded" && sourceState["state"]?.GetValue<string>() != "current")
        {
            job.State = "failed"; job.Error = "Git source changed while the managed run was executing.";
            result["state"] = "failed"; result["exitCode"] = 1;
            diagnostics.Add(new JsonObject { ["severity"] = "error", ["message"] = job.Error });
            result["validatedCapabilities"] = new JsonArray();
        }
        if (job.State == "succeeded" && job.RecipeId is "sage.exact.v1" or "sage.surface.v1")
        {
            try
            {
                result["outputManifestSha256"] = job.RecipeId == "sage.surface.v1"
                    ? SageOutputArtifactStore.WriteSurface(job.Directory, job.Id)
                    : SageOutputArtifactStore.WriteExact(job.Directory, job.Id);
                result["outputManifestReference"] = SageOutputArtifactStore.ManifestName;
            }
            catch (Exception error) when (error is IOException or InvalidOperationException or InvalidDataException
                or JsonException or UnauthorizedAccessException or FormatException)
            {
                job.State = "failed"; job.Error = "Sage output artifact publication failed: " + error.Message;
                result["state"] = "failed"; result["exitCode"] = 1;
                result["validatedCapabilities"] = new JsonArray();
                diagnostics.Add(new JsonObject { ["severity"] = "error", ["code"] = "output-artifact-failed", ["message"] = job.Error });
            }
        }
        var qualification = ScientificQualificationRecords.Save(job.Directory, result, ScientificSourceRoot, AppContext.BaseDirectory);
        if (qualification != null)
        {
            result["qualificationSha256"] = qualification;
            result["qualificationReference"] = "qualifications.json";
        }
        var temporary = Path.Combine(job.Directory, "results.json.tmp");
        File.WriteAllText(temporary, result.ToJsonString(ScientificJson), new UTF8Encoding(false));
        File.Move(temporary, path, true);
        job.Result = JsonSerializer.SerializeToElement(result, ScientificJson);
        ScientificSend(new { type = "scientific.runtime.job", job = ScientificJobSnapshot(job) });
    }
}
