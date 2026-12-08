using System.Diagnostics;
using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.WinForms;

namespace BatchLauncher;

public partial class Form1
{
    private readonly ConcurrentDictionary<string, ScientificJob> _scientificJobs = new(StringComparer.Ordinal);
    private readonly SemaphoreSlim _scientificGate = new(1, 1);
    private bool _scientificCloseHook;
    private sealed class ScientificJob
    {
        public string Id { get; init; } = Guid.NewGuid().ToString("N");
        public required string ProfileId { get; init; }
        public required string RuntimeId { get; init; }
        public required string RecipeId { get; init; }
        public required string Directory { get; init; }
        public DateTimeOffset StartedAtUtc { get; } = DateTimeOffset.UtcNow;
        public string State { get; set; } = "running";
        public string? Error { get; set; }
        public long DurationMs { get; set; }
        public string Stage { get; set; } = "queued";
        public int? ExitCode { get; set; }
        public string? CompilerVersion { get; set; }
        public string? EnvironmentFingerprint { get; set; }
        public JsonObject? FingerprintComponents { get; set; }
        public JsonObject? SourceSnapshot { get; set; }
        public List<JsonObject> ExecutedFiles { get; } = new();
        public JsonElement? Request { get; set; }
        public JsonElement? Result { get; set; }
        public List<object> Steps { get; } = new();
        public CancellationTokenSource Cancellation { get; init; } = new();
        public StringBuilder Log { get; } = new();
        public object Sync { get; } = new();
    }
    private static readonly JsonSerializerOptions ScientificJson = new() { PropertyNamingPolicy=JsonNamingPolicy.CamelCase };
    private static string ScientificRepositoryRoot()
    {
        for(var directory=new DirectoryInfo(AppContext.BaseDirectory);directory!=null;directory=directory.Parent)
            if(File.Exists(Path.Combine(directory.FullName,"BatchLauncher","BatchLauncher.csproj"))) return directory.FullName;
        return AppContext.BaseDirectory;
    }
    private static string ScientificDataRoot => SageSetup.Load().EvidenceRoot;
    private static string LegacyScientificDataRoot => Path.Combine(ScientificRepositoryRoot(), ".scientific");
    private static string ScientificSourceRoot => File.Exists(Path.Combine(ScientificRepositoryRoot(), "tools", "scientific-sage-worker.py"))
        ? ScientificRepositoryRoot() : AppContext.BaseDirectory;
    private static string ScientificReportPath()
    {
        var path=Path.Combine(ScientificDataRoot,"runtime-report.json");
        return File.Exists(path)?path:Path.Combine(AppContext.BaseDirectory,"ui","scientific-runtime-report.json");
    }
    private static JsonElement ScientificReport()
    {
        var path=ScientificReportPath();
        if(!File.Exists(path)||new FileInfo(path).Length>1048576) throw new InvalidOperationException("Install/inspect local environments first.");
        using var document=JsonDocument.Parse(File.ReadAllText(path)); return document.RootElement.Clone();
    }
    private static string ScientificScopedFile(string root,string relative) => ScientificArtifactFiles.ScopedFile(root, relative);
    private static IEnumerable<Control> ScientificControls(Control parent)
    {
        foreach(Control child in parent.Controls){yield return child;foreach(var nested in ScientificControls(child))yield return nested;}
    }
    private void ScientificSend(object message)
    {
        if(IsDisposed||Disposing)return;
        if(InvokeRequired){try{BeginInvoke(new Action(()=>ScientificSend(message)));}catch(InvalidOperationException){}return;}
        var view=ScientificControls(this).OfType<WebView2>().FirstOrDefault(item=>item.CoreWebView2?.Source.StartsWith("https://app.local/",StringComparison.OrdinalIgnoreCase)==true);
        view?.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(message,ScientificJson));
    }
    private static object ScientificJobSnapshot(ScientificJob job)
    {
        lock(job.Sync)return new{jobId=job.Id,profileId=job.ProfileId,runtimeId=job.RuntimeId,recipeId=job.RecipeId,state=job.State,stage=job.Stage,startedAtUtc=job.StartedAtUtc,durationMs=job.DurationMs,error=job.Error,log=job.Log.ToString(),outputDirectory=job.Directory,request=job.Request,result=job.Result};
    }
    private void ScientificLog(ScientificJob job,string text)
    {
        lock(job.Sync)
        {
            job.Log.Append(text);if(job.Log.Length>65536)job.Log.Remove(0,job.Log.Length-65536);
            var compiler=Regex.Match(job.Log.ToString(),@"(?:MSVC |CXX compiler identification is MSVC )(?<version>19\.\d+\.\d+(?:\.\d+)?)");
            if(compiler.Success)job.CompilerVersion=compiler.Groups["version"].Value;
            var path=Path.Combine(job.Directory,"full.log");if(!File.Exists(path)||new FileInfo(path).Length<16777216)File.AppendAllText(path,text,Encoding.UTF8);
        }
        // Internal resilience probes own processes but do not replace the managed parent in the UI.
        if (_scientificJobs.TryGetValue(job.ProfileId + ":" + job.RuntimeId, out var current)
            && ReferenceEquals(current, job))
            ScientificSend(new{type="scientific.runtime.job",job=ScientificJobSnapshot(job)});
    }
    private static string ScientificExecutable(string name)
    {
        foreach(var folder in(Environment.GetEnvironmentVariable("PATH")??"").Split(';',StringSplitOptions.RemoveEmptyEntries)){var path=Path.Combine(folder.Trim('"'),name);if(File.Exists(path))return path;}
        if(name=="pwsh.exe"){var path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"PowerShell","7",name);if(File.Exists(path))return path;}
        throw new FileNotFoundException(name+" is required by this action.");
    }
    private async Task HandleScientificRuntimeAsync(JsonElement source)
    {
        var request = source.Clone();
        var profileId = request.TryGetProperty("profileId", out var profile) ? profile.GetString() ?? "" : "";
        var requestId = request.TryGetProperty("requestId", out var identifier) ? identifier.GetString() : null;
        var action = request.TryGetProperty("action", out var operation) ? operation.GetString() ?? "" : "";
        var runtimeId = request.TryGetProperty("runtimeId", out var runtime) ? runtime.GetString() ?? "" : "";
        object? data = null; string? error = null;
        try
        {
            if (profileId.Length is 0 or >128) throw new InvalidOperationException("Select a workspace profile.");
            if (runtimeId.Length > 0 && runtimeId != "sage-wsl")
                throw new InvalidOperationException("Only SageMath is available in this app.");
            if (action is not ("status" or "history" or "qualification-summary" or "history-result"
                or "sage-recipe" or "stop" or "open-log" or "open-output" or "history-open-log"
                or "history-open-output" or "history-reveal-artifact" or "history-open-artifact"
                or "history-output-page" or "history-output-export"
                or "sage-setup-status" or "sage-setup-save" or "sage-setup-check"))
                throw new InvalidOperationException("Sage action is not registered.");
            if (!_scientificCloseHook)
            {
                _scientificCloseHook = true;
                FormClosed += (_, _) =>
                {
                    _scientificLifetime.Cancel();
                    foreach (var job in _scientificJobs.Values)
                        if (job.State == "running") job.Cancellation.Cancel();
                };
            }
            if (action == "sage-setup-status") data = SageSetup.Load();
            else if (action == "sage-setup-save")
            {
                if (_scientificJobs.Values.Any(job => job.State == "running"))
                    throw new InvalidOperationException("Finish or stop the managed Sage job before changing setup.");
                var settings = request.GetProperty("settings");
                data = SageSetup.Save(new SageSetupValues(
                    settings.GetProperty("wslDistro").GetString() ?? "",
                    settings.GetProperty("sageExecutable").GetString() ?? "",
                    settings.GetProperty("jupyterPython").GetString() ?? "",
                    settings.GetProperty("evidenceRoot").GetString() ?? ""));
            }
            else if (action == "sage-setup-check")
                data = await Task.Run(() => SageSetup.Check(request.GetProperty("component").GetString() ?? "", SageSetup.Load()));
            else if (action == "status")
                data = _scientificJobs.Values.Where(job => job.ProfileId == profileId).Select(ScientificJobSnapshot).ToArray();
            else if (action == "history")
            {
                await Task.Run(() => ScientificNotebookRunRecovery.Recover(ScientificDataRoot));
                data = ScientificHistoryList(profileId);
            }
            else if (action == "qualification-summary")
                data = await Task.Run(() => ScientificQualificationSummary(profileId, "sage-wsl"));
            else if (action == "history-result")
                data = await Task.Run(() => ScientificHistoryResult(profileId, request.GetProperty("jobId").GetString() ?? ""));
            else if (action is "history-output-page" or "history-output-export")
                data = await Task.Run(() => ScientificHistoryTable(profileId, request, action));
            else if (action is "history-open-log" or "history-open-output" or "history-reveal-artifact" or "history-open-artifact")
                data = ScientificHistoryOpen(profileId, request, action);
            else if (action == "sage-recipe")
                data = ScientificSageStart(profileId, "sage-wsl", request);
            else
            {
                if (!_scientificJobs.TryGetValue(profileId + ":sage-wsl", out var job)
                    || request.GetProperty("jobId").GetString() != job.Id)
                    throw new InvalidOperationException("Job is no longer current.");
                if (action == "stop") { job.Cancellation.Cancel(); data = ScientificJobSnapshot(job); }
                else
                {
                    var path = action == "open-log" ? Path.Combine(job.Directory, "full.log") : job.Directory;
                    var start = new ProcessStartInfo(action == "open-log" ? "notepad.exe" : "explorer.exe") { UseShellExecute = true };
                    start.ArgumentList.Add(path); Process.Start(start); data = new { path };
                }
            }
        }
        catch (Exception exception) { error = exception.Message; }
        ScientificSend(new { type = "scientific.runtime.result", profileId, requestId, action, runtimeId, data, error });
    }
}
