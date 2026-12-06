using System.Diagnostics;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace BatchLauncher;

internal sealed record SageSetupValues(string WslDistro, string SageExecutable, string JupyterPython, string EvidenceRoot);

internal static class SageSetup
{
    private static string DirectoryPath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DevShellSage");
    private static string SettingsPath => Path.Combine(DirectoryPath, "setup.json");
    private static readonly Regex DistroName = new("^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$", RegexOptions.CultureInvariant);
    private static readonly Regex WslExecutable = new("^/[A-Za-z0-9_./-]{1,250}$", RegexOptions.CultureInvariant);

    internal static SageSetupValues Load()
    {
        var fallback = new SageSetupValues(
            Environment.GetEnvironmentVariable("DEVSHELL_SAGE_WSL_DISTRO")
                ?? Environment.GetEnvironmentVariable("MATH3D_WSL_DISTRO") ?? "Ubuntu",
            Environment.GetEnvironmentVariable("DEVSHELL_SAGE_EXECUTABLE") ?? "",
            Environment.GetEnvironmentVariable("DEVSHELL_SAGE_JUPYTER_PYTHON") ?? "",
            Path.Combine(DirectoryPath, "evidence"));
        if (!File.Exists(SettingsPath)) return fallback;
        try
        {
            var saved = JsonSerializer.Deserialize<SageSetupValues>(File.ReadAllText(SettingsPath));
            return saved == null ? fallback : Validate(saved);
        }
        catch (Exception error) when (error is IOException or JsonException or InvalidOperationException
            or UnauthorizedAccessException) { return fallback; }
    }

    internal static SageSetupValues Validate(SageSetupValues value)
    {
        if (!DistroName.IsMatch(value.WslDistro)) throw new InvalidOperationException("Invalid WSL distribution name.");
        if (value.SageExecutable.Length > 0 && (!WslExecutable.IsMatch(value.SageExecutable)
            || value.SageExecutable.Split('/').Any(part => part is "." or "..")))
            throw new InvalidOperationException("Sage executable must be a safe absolute WSL path.");
        if (value.JupyterPython.Length > 0 && !Path.IsPathFullyQualified(value.JupyterPython))
            throw new InvalidOperationException("Jupyter Python must be an absolute Windows path.");
        if (!Path.IsPathFullyQualified(value.EvidenceRoot) || Path.GetPathRoot(value.EvidenceRoot) == Path.GetFullPath(value.EvidenceRoot))
            throw new InvalidOperationException("Evidence root must be an absolute directory path.");
        return value;
    }

    internal static SageSetupValues Save(SageSetupValues value)
    {
        value = Validate(value);
        Directory.CreateDirectory(DirectoryPath);
        var temporary = SettingsPath + ".tmp";
        File.WriteAllText(temporary, JsonSerializer.Serialize(value));
        File.Move(temporary, SettingsPath, true);
        return value;
    }

    internal static object Check(string component, SageSetupValues setup)
    {
        try
        {
            return component switch
            {
                "wsl" => CheckProcess(component, "wsl.exe", ["-d", setup.WslDistro, "--exec", "/bin/sh", "-c", "printf 'WSL ready'"],
                    text => text.Contains("WSL ready", StringComparison.Ordinal),
                    "Distribution starts.", "Distribution did not start."),
                "sage" => CheckProcess(component, "wsl.exe", ["-d", setup.WslDistro, "--exec", "/bin/sh", "-c",
                    setup.SageExecutable.Length > 0
                        ? "test -x \"$1\" && \"$1\" --version"
                        : "for sage in /usr/bin/sage /usr/local/bin/sage \"$HOME/miniforge3/envs/sage/bin/sage\" \"$HOME/mambaforge/envs/sage/bin/sage\" \"$HOME/miniconda3/envs/sage/bin/sage\"; do if test -x \"$sage\"; then \"$sage\" --version; exit $?; fi; done; exit 127",
                    "sage-check", setup.SageExecutable],
                    text => text.Contains("SageMath", StringComparison.OrdinalIgnoreCase)
                        || text.Contains("Sage", StringComparison.OrdinalIgnoreCase),
                    "Sage executable responds.", "Sage executable is unavailable."),
                "jupyter" => CheckJupyter(setup.JupyterPython),
                "evidence" => CheckEvidence(setup.EvidenceRoot),
                _ => throw new InvalidOperationException("Unknown setup component.")
            };
        }
        catch (Exception error) when (error is IOException or InvalidOperationException or UnauthorizedAccessException
            or System.ComponentModel.Win32Exception)
        { return new { component, state = "unavailable", detail = error.Message }; }
    }

    private static object CheckProcess(string component, string executable, string[] arguments,
        Func<string, bool> accepts, string success, string failure)
    {
        var start = new ProcessStartInfo(executable) { UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var argument in arguments) start.ArgumentList.Add(argument);
        using var process = Process.Start(start) ?? throw new InvalidOperationException("Could not start " + executable);
        var output = process.StandardOutput.ReadToEndAsync();
        var errors = process.StandardError.ReadToEndAsync();
        if (!process.WaitForExit(30000))
        {
            process.Kill(entireProcessTree: true);
            return new { component, state = "unknown", detail = "Check timed out after 30 seconds." };
        }
        Task.WaitAll(output, errors);
        var passed = process.ExitCode == 0 && accepts(output.Result + errors.Result);
        return new { component, state = passed ? "ready" : "unavailable", detail = passed ? success : failure };
    }

    private static object CheckJupyter(string python)
    {
        if (python.Length == 0 || !File.Exists(python))
            return new { component = "jupyter", state = "unavailable", detail = "Select an existing Jupyter Python executable." };
        return CheckProcess("jupyter", python, ["-c", "import nbclient, nbformat, ipykernel; print('Jupyter ready')"],
            text => text.Contains("Jupyter ready", StringComparison.Ordinal), "Pinned notebook dependencies import.",
            "Jupyter Python cannot import nbclient, nbformat, and ipykernel.");
    }

    private static object CheckEvidence(string root)
    {
        Directory.CreateDirectory(root);
        var path = Path.Combine(root, ".sage-write-check-" + Guid.NewGuid().ToString("N"));
        try { File.WriteAllText(path, "sage"); return new { component = "evidence", state = "ready", detail = "Evidence root is writable." }; }
        finally { if (File.Exists(path)) File.Delete(path); }
    }
}
