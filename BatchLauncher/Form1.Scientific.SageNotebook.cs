using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace BatchLauncher;

public partial class Form1
{
    private async Task ScientificExecuteSageNotebookAsync(ScientificJob job)
    {
        var parameters = job.Request?.GetProperty("parameters") ?? throw new InvalidDataException("Notebook parameters are missing.");
        var python = parameters.GetProperty("jupyterPython").GetString() ?? "";
        if (python.Length == 0) python = SageSetup.Load().JupyterPython;
        var sageResult = parameters.GetProperty("sageResultPath").GetString() ?? "";
        if (!Path.IsPathFullyQualified(python) || !File.Exists(python)
            || !Path.IsPathFullyQualified(sageResult) || !File.Exists(sageResult))
            throw new InvalidOperationException("Select existing absolute Jupyter Python and Sage result paths.");
        var script = Path.Combine(ScientificSourceRoot, "tools", "sage_jupyter_handoff.py");
        if (new FileInfo(sageResult).Length > 65536) throw new InvalidDataException("Sage result exceeds 64 KiB.");
        using var sageDocument = JsonDocument.Parse(File.ReadAllText(sageResult));
        var operation = sageDocument.RootElement.GetProperty("operation").GetString();
        var notebookName = operation switch
        {
            "rational.add" => "sage_exact_handoff.ipynb",
            "polynomial.factor" => "sage_polynomial_handoff.ipynb",
            "matrix.solve" => "sage_matrix_handoff.ipynb",
            _ => throw new InvalidOperationException("Only rational.add, polynomial.factor and matrix.solve notebook handoffs are supported.")
        };
        var notebook = Path.Combine(ScientificSourceRoot, "JupyterWorkspace", "notebooks", notebookName);
        if (!File.Exists(script) || !File.Exists(notebook)) throw new FileNotFoundException("Pinned notebook handoff source is missing.");
        foreach (var path in new[] { python, script, notebook, sageResult })
            job.ExecutedFiles.Add(ScientificRunFingerprint.ExecutedFile(path, path == python ? "executable" : "argument"));
        var output = Path.Combine(job.Directory, "handoff");
        var start = new ProcessStartInfo(python) { WorkingDirectory = ScientificSourceRoot,
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true,
            RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
        foreach (var argument in new[] { script, "run", "--sage-result", sageResult,
            "--output-root", output, "--run-id", job.Id }) start.ArgumentList.Add(argument);
        start.Environment.Remove("PYTHONPATH");
        start.Environment["PYTHONNOUSERSITE"] = "1";
        job.Stage = "jupyter-kernel";
        using var process = new Process { StartInfo = start };
        using var owner = new OwnedProcessJob();
        using var cancellation = CancellationTokenSource.CreateLinkedTokenSource(job.Cancellation.Token, _scientificLifetime.Token);
        cancellation.CancelAfter(TimeSpan.FromSeconds(180));
        if (!process.Start()) throw new InvalidOperationException("Could not start the pinned notebook runner.");
        owner.Add(process);
        var stdout = process.StandardOutput.ReadToEndAsync();
        var stderr = process.StandardError.ReadToEndAsync();
        try { await process.WaitForExitAsync(cancellation.Token); }
        catch (OperationCanceledException)
        {
            owner.Stop(); await process.WaitForExitAsync();
            if (job.Cancellation.IsCancellationRequested || _scientificLifetime.IsCancellationRequested) throw;
            throw new TimeoutException("Pinned notebook execution exceeded 180 seconds.");
        }
        ScientificLog(job, (await stdout) + (await stderr));
        job.ExitCode = process.ExitCode;
        var resultPath = Path.Combine(output, "results.json");
        if (process.ExitCode != 0 || !File.Exists(resultPath))
            throw new InvalidOperationException("Pinned notebook execution failed. Open the managed log.");
        using var result = JsonDocument.Parse(File.ReadAllText(resultPath));
        if (result.RootElement.GetProperty("runId").GetString() != job.Id
            || result.RootElement.GetProperty("state").GetString() != "succeeded")
            throw new InvalidDataException("Notebook result identity or state is invalid.");
        var saved = JsonNode.Parse(File.ReadAllText(resultPath)) as JsonObject
            ?? throw new InvalidDataException("Notebook evidence is not an object.");
        var managedRoot = Path.GetFullPath(Path.Combine(ScientificDataRoot, "runs"));
        var inputPath = Path.GetFullPath(sageResult);
        var sourceFolder = Directory.GetParent(Directory.GetParent(inputPath)?.FullName ?? "")?.FullName;
        var capability = operation switch
        {
            "rational.add" => "math.rational.add",
            "polynomial.factor" => "math.polynomial.factor",
            "matrix.solve" => "math.matrix.solve",
            _ => null
        };
        if (capability != null && saved["operation"]?.GetValue<string>() == operation
            && sourceFolder != null && Regex.IsMatch(Path.GetFileName(sourceFolder), "^[0-9a-f]{32}$")
            && string.Equals(Path.GetDirectoryName(sourceFolder), managedRoot, StringComparison.OrdinalIgnoreCase)
            && string.Equals(inputPath, Path.Combine(sourceFolder, "exact", "results.json"), StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                var sourceRun = ScientificHistoryReadDirectory(job.ProfileId, Path.GetFileName(sourceFolder)).Result;
                var current = ScientificQualificationSummary(job.ProfileId, job.RuntimeId)["currentRecords"] as JsonArray;
                var lower = current?.OfType<JsonObject>().FirstOrDefault(item =>
                    item["capabilityId"]?.GetValue<string>() == capability
                    && item["level"]?.GetValue<string>() == "L4"
                    && item["evidenceId"]?.GetValue<string>() == "sage.exact-reproducibility");
                if (sourceRun.GetProperty("recipeId").GetString() == "sage.exact.v1"
                    && sourceRun.GetProperty("operation").GetString() == operation
                    && sourceRun.GetProperty("state").GetString() == "succeeded"
                    && sourceRun.GetProperty("runId").GetString() == saved["sageRunId"]?.GetValue<string>()
                    && lower?["recordId"]?.GetValue<string>() is { Length: 64 } recordId)
                {
                    saved["sageConsumerEvidence"] = new JsonObject
                    {
                        ["verdict"] = "verified-typed-handoff",
                        ["operation"] = operation,
                        ["capabilityId"] = capability,
                        ["sageRunId"] = saved["sageRunId"]?.GetValue<string>(),
                        ["sageResultSha256"] = ScientificHash(inputPath),
                        ["notebookRecordSha256"] = ScientificHash(resultPath),
                        ["executedNotebookSha256"] = saved["hashes"]?["executed.ipynb"]?.GetValue<string>(),
                        ["lowerQualification"] = new JsonObject { ["records"] = new JsonArray(
                            new JsonObject { ["capabilityId"] = capability, ["recordId"] = recordId }) }
                    };
                }
            }
            catch (Exception error) when (error is IOException or InvalidOperationException or UnauthorizedAccessException
                or JsonException or KeyNotFoundException)
            {
                Debug.WriteLine($"Sage L5 qualification unavailable: {error.Message}");
            }
        }
        File.WriteAllText(Path.Combine(job.Directory, "results.json"), saved.ToJsonString(), new UTF8Encoding(false));
    }
}
