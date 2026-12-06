using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace BatchLauncher;

internal static class ScientificArtifactFiles
{
    internal const long MaxArtifactBytes = 64 * 1024 * 1024;

    internal static string MediaType(string path) => Path.GetExtension(path).ToLowerInvariant() switch
    {
        ".png" => "image/png", ".ipynb" => "application/x-ipynb+json",
        ".txt" or ".log" or ".sha256" => "text/plain", _ => "application/json"
    };

    internal static string Hash(string path)
    {
        using var stream = File.OpenRead(path);
        return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
    }

    internal static string ScopedFile(string root, string relative)
    {
        if (string.IsNullOrWhiteSpace(relative) || Path.IsPathRooted(relative) || relative.Contains(':') || relative.Contains('\\')
            || relative.Split('/').Any(part => part is "" or "." or ".."))
            throw new InvalidOperationException("Expected a safe relative artifact path.");
        var path = Path.GetFullPath(Path.Combine(root, relative));
        if (!path.StartsWith(Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Artifact escapes root.");
        for (FileSystemInfo? item = new FileInfo(path); item != null; item = item is FileInfo file ? file.Directory : ((DirectoryInfo)item).Parent)
        {
            if (item.Exists && (item.Attributes & FileAttributes.ReparsePoint) != 0)
                throw new InvalidOperationException("Symlink/junction artifacts are not allowed.");
            if (string.Equals(item.FullName, Path.GetFullPath(root), StringComparison.OrdinalIgnoreCase)) break;
        }
        return path;
    }

    internal static JsonObject? Describe(string directory, string relative)
    {
        var path = ScopedFile(directory, relative);
        if (!File.Exists(path) || new FileInfo(path).Length is <= 0 or > MaxArtifactBytes) return null;
        return new JsonObject { ["path"] = relative, ["mediaType"] = MediaType(path), ["bytes"] = new FileInfo(path).Length, ["sha256"] = Hash(path) };
    }

    internal static string ResolveRegistered(string directory, JsonElement result, string relative)
    {
        if (result.GetProperty("state").GetString() != "succeeded")
            throw new InvalidOperationException("Only successful runs have output artifacts.");
        if (!result.TryGetProperty("artifacts", out var artifacts) || artifacts.ValueKind != JsonValueKind.Array)
            throw new InvalidOperationException("Artifact is not registered in this run.");
        var artifact = artifacts.EnumerateArray().FirstOrDefault(item => item.GetProperty("path").GetString() == relative);
        if (artifact.ValueKind != JsonValueKind.Object) throw new InvalidOperationException("Artifact is not registered in this run.");
        var path = ScopedFile(directory, relative);
        if (!File.Exists(path)) throw new InvalidOperationException("Artifact is no longer available.");
        if (new FileInfo(path).Length is <= 0 or > MaxArtifactBytes) throw new InvalidOperationException("Artifact is empty or exceeds the 64 MiB limit.");
        if (artifact.TryGetProperty("sha256", out var expected) && !string.Equals(Hash(path), expected.GetString(), StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Output artifact changed since it was recorded.");
        return path;
    }

#if !BROKER
    internal static WorkspaceImagePreview ImagePreview(string directory, JsonElement result, string relative)
    {
        var path = ResolveRegistered(directory, result, relative);
        if (!Path.GetExtension(path).Equals(".png", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Scientific image preview supports PNG artifacts only.");
        return WorkspaceFiles.ImagePreview(directory, relative);
    }
#endif
}
