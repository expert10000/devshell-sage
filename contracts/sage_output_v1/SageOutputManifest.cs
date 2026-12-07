using System.Text.Json;
using System.Text.RegularExpressions;

namespace BatchLauncher;

public static class SageOutputManifest
{
    public const int MaxArtifacts = 16;
    public const long MaxArtifactBytes = 16_777_216;
    public const long MaxRunBytes = 67_108_864;
    public const int MaxRowsPerArtifact = 100_000;
    public const int MaxItemsPerArtifact = 100_000;
    public const int MaxPreviewItems = 100;

    private static readonly Regex RunId = new("^[0-9a-f]{32}\\z", RegexOptions.CultureInvariant);
    private static readonly Regex Hash = new("^[0-9a-f]{64}\\z", RegexOptions.CultureInvariant);
    private static readonly Regex PathName = new("^(?:[A-Za-z0-9][A-Za-z0-9._-]*/)*[A-Za-z0-9][A-Za-z0-9._-]*\\z", RegexOptions.CultureInvariant);
    private static readonly Regex ArtifactId = new("^[a-z][a-z0-9-]{0,63}\\z", RegexOptions.CultureInvariant);
    private static readonly Regex Recipe = new("^sage\\.[a-z0-9.-]{1,60}\\z", RegexOptions.CultureInvariant);
    private static readonly string[] MediaTypes = ["application/json", "text/csv", "text/tab-separated-values", "image/svg+xml"];
    private static readonly string[] ViewTypes = ["typed-result", "table", "plot-2d", "geometry-3d", "report"];

    private static InvalidOperationException Error(string code, string message) => new($"{code}: {message}");

    private static void Fields(JsonElement value, string label, params string[] names)
    {
        if (value.ValueKind != JsonValueKind.Object || value.EnumerateObject().Count() != names.Length
            || names.Any(name => !value.TryGetProperty(name, out _)))
            throw Error("invalid-manifest", $"{label} has missing or unknown fields.");
    }

    private static string Text(JsonElement value, Regex expression, string label)
    {
        if (value.ValueKind != JsonValueKind.String || value.GetString() is not { } text || !expression.IsMatch(text))
            throw Error("invalid-manifest", $"{label} has an invalid value.");
        return text;
    }

    private static string SafePath(JsonElement value, string label)
    {
        if (value.ValueKind != JsonValueKind.String || value.GetString() is not { } text
            || text.Length > 240 || !PathName.IsMatch(text))
            throw Error("unsafe-path", $"{label} must be a safe relative path.");
        return text;
    }

    private static long Bounded(JsonElement value, long minimum, long maximum, string label)
    {
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt64(out var number)
            || number < minimum || number > maximum)
            throw Error("limit-exceeded", $"{label} must be an integer from {minimum} to {maximum}.");
        return number;
    }

    public static JsonElement Parse(JsonElement value, string? expectedRunId = null)
    {
        Fields(value, "manifest", "schemaVersion", "kind", "runId", "runtimeId", "recipeId", "source", "limits", "artifacts");
        if (value.GetProperty("schemaVersion").ValueKind != JsonValueKind.Number
            || !value.GetProperty("schemaVersion").TryGetInt32(out var version) || version != 1)
            throw Error("unsupported-version", "Only Sage output manifest version 1 is supported.");
        if (value.GetProperty("kind").ValueKind != JsonValueKind.String
            || value.GetProperty("kind").GetString() != "sage-output-manifest"
            || value.GetProperty("runtimeId").ValueKind != JsonValueKind.String
            || value.GetProperty("runtimeId").GetString() != "sage-wsl")
            throw Error("invalid-manifest", "Sage output identity is invalid.");
        var runId = Text(value.GetProperty("runId"), RunId, "runId");
        if (expectedRunId != null && runId != expectedRunId)
            throw Error("source-mismatch", "Manifest run ID differs from the managed run.");
        Text(value.GetProperty("recipeId"), Recipe, "recipeId");
        var source = value.GetProperty("source");
        Fields(source, "source", "requestPath", "requestSha256", "resultPath", "resultSha256");
        var requestPath = SafePath(source.GetProperty("requestPath"), "source.requestPath");
        var resultPath = SafePath(source.GetProperty("resultPath"), "source.resultPath");
        Text(source.GetProperty("requestSha256"), Hash, "source.requestSha256");
        var resultHash = Text(source.GetProperty("resultSha256"), Hash, "source.resultSha256");
        if (requestPath == resultPath) throw Error("source-mismatch", "Request and result paths must differ.");
        var limits = value.GetProperty("limits");
        Fields(limits, "limits", "maxArtifacts", "maxArtifactBytes", "maxRunBytes", "maxRowsPerArtifact", "maxItemsPerArtifact", "maxPreviewItems");
        foreach (var (name, bound) in new (string, long)[] {
            ("maxArtifacts", MaxArtifacts), ("maxArtifactBytes", MaxArtifactBytes), ("maxRunBytes", MaxRunBytes),
            ("maxRowsPerArtifact", MaxRowsPerArtifact), ("maxItemsPerArtifact", MaxItemsPerArtifact), ("maxPreviewItems", MaxPreviewItems) })
            if (limits.GetProperty(name).ValueKind != JsonValueKind.Number
                || !limits.GetProperty(name).TryGetInt64(out var declared) || declared != bound)
                throw Error("limit-exceeded", "Manifest limits must match version 1.");
        var artifacts = value.GetProperty("artifacts");
        if (artifacts.ValueKind != JsonValueKind.Array || artifacts.GetArrayLength() is < 1 or > MaxArtifacts)
            throw Error("limit-exceeded", "Manifest must list 1 to 16 artifacts.");
        var ids = new HashSet<string>(StringComparer.Ordinal);
        var paths = new HashSet<string>(StringComparer.Ordinal);
        long totalBytes = 0;
        var sourceResult = false;
        var index = 0;
        foreach (var artifact in artifacts.EnumerateArray())
        {
            Fields(artifact, $"artifact {index++}", "id", "path", "mediaType", "viewType", "schemaVersion", "bytes", "rowCount", "itemCount", "sha256", "preview");
            var id = Text(artifact.GetProperty("id"), ArtifactId, "artifact.id");
            var path = SafePath(artifact.GetProperty("path"), "artifact.path");
            if (!ids.Add(id) || !paths.Add(path)) throw Error("duplicate-artifact", "Artifact IDs and paths must be unique.");
            if (artifact.GetProperty("mediaType").ValueKind != JsonValueKind.String
                || !MediaTypes.Contains(artifact.GetProperty("mediaType").GetString(), StringComparer.Ordinal)
                || artifact.GetProperty("viewType").ValueKind != JsonValueKind.String
                || !ViewTypes.Contains(artifact.GetProperty("viewType").GetString(), StringComparer.Ordinal))
                throw Error("invalid-manifest", "Artifact media or view type is unsupported.");
            Bounded(artifact.GetProperty("schemaVersion"), 1, 16, "artifact.schemaVersion");
            totalBytes += Bounded(artifact.GetProperty("bytes"), 1, MaxArtifactBytes, "artifact.bytes");
            Bounded(artifact.GetProperty("rowCount"), 0, MaxRowsPerArtifact, "artifact.rowCount");
            var items = Bounded(artifact.GetProperty("itemCount"), 0, MaxItemsPerArtifact, "artifact.itemCount");
            var hash = Text(artifact.GetProperty("sha256"), Hash, "artifact.sha256");
            var preview = artifact.GetProperty("preview");
            Fields(preview, "preview", "mode", "pageSize");
            if (preview.GetProperty("mode").ValueKind != JsonValueKind.String
                || preview.GetProperty("mode").GetString() is not ("inline" or "paged"))
                throw Error("invalid-manifest", "Preview mode is unsupported.");
            var pageSize = Bounded(preview.GetProperty("pageSize"), 1, MaxPreviewItems, "preview.pageSize");
            if (preview.GetProperty("mode").GetString() == "inline" && items > pageSize)
                throw Error("limit-exceeded", "Inline preview cannot exceed its page size.");
            if (path == resultPath)
            {
                if (artifact.GetProperty("viewType").GetString() != "typed-result" || hash != resultHash)
                    throw Error("source-mismatch", "Typed result artifact must match the source result hash.");
                sourceResult = true;
            }
        }
        if (!sourceResult) throw Error("source-mismatch", "Manifest must register the source typed result.");
        if (totalBytes > MaxRunBytes) throw Error("limit-exceeded", "Declared artifacts exceed the run byte limit.");
        return value.Clone();
    }
}
