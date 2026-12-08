using System.Numerics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization.Metadata;

namespace BatchLauncher;

// Sidecars never alter the exact v1 worker contract or its qualification records.
public static class SageOutputArtifactStore
{
    public const string ManifestName = "output-manifest.v1.json";
    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, TypeInfoResolver = new DefaultJsonTypeInfoResolver() };
    private static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
    private static byte[] Read(string root, string relative, long limit)
    {
        var path = Path.Combine(root, relative.Replace('/', Path.DirectorySeparatorChar));
        var directory = Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        if (!Path.GetFullPath(path).StartsWith(directory, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("unsafe-path: Artifact escapes the run directory.");
        for (var parent = Path.GetDirectoryName(path); parent != null && parent.Length >= directory.Length; parent = Path.GetDirectoryName(parent))
            if (Directory.Exists(parent) && (File.GetAttributes(parent) & FileAttributes.ReparsePoint) != 0)
                throw new InvalidDataException("unsafe-path: Artifact directory is a link.");
        if (!File.Exists(path)) throw new InvalidDataException("missing-artifact: " + relative);
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidDataException("unsafe-path: Artifact is a link.");
        if (new FileInfo(path).Length is < 1 or > SageOutputManifest.MaxArtifactBytes || new FileInfo(path).Length > limit)
            throw new InvalidDataException("limit-exceeded: " + relative);
        return File.ReadAllBytes(path);
    }
    private static void Create(string path, byte[] bytes)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        stream.Write(bytes);
        stream.Flush(true);
    }
    private static string Exact(JsonNode? value)
    {
        if (value is not JsonObject item) throw new InvalidDataException("invalid-result: Expected a rational value.");
        var numerator = item["numerator"]?.GetValue<string>() ?? throw new InvalidDataException("invalid-result: Missing numerator.");
        var denominator = item["denominator"]?.GetValue<string>() ?? throw new InvalidDataException("invalid-result: Missing denominator.");
        return denominator == "1" ? numerator : numerator + "/" + denominator;
    }
    private static JsonObject Table(JsonObject result)
    {
        var operation = result["operation"]!.GetValue<string>();
        var value = result["result"]!.AsObject();
        var columns = new JsonArray(); var rows = new JsonArray();
        void SetColumns(params string[] labels) { foreach (var label in labels) columns.Add(label); }
        void Row(params string[] cells) { var row = new JsonArray(); foreach (var cell in cells) row.Add(cell); rows.Add(row); }
        if (operation == "rational.add")
        {
            SetColumns("Term", "Exact value");
            foreach (var name in new[] { "left", "right", "sum" }) Row(name, Exact(value[name]));
        }
        else if (operation == "polynomial.factor")
        {
            SetColumns("Factor", "Coefficients, constant first", "Multiplicity");
            var index = 0;
            foreach (var factor in value["factors"]!.AsArray())
            {
                var item = factor!.AsObject();
                Row((++index).ToString(), string.Join(", ", item["coefficients"]!.AsArray().Select(Exact)), item["multiplicity"]!.ToString());
            }
        }
        else if (operation == "matrix.solve")
        {
            SetColumns("Variable", "Exact solution", "Right-hand side");
            var solution = value["solution"]!.AsArray(); var rhs = value["rhs"]!.AsArray();
            for (var index = 0; index < solution.Count; index++) Row("x" + (index + 1), Exact(solution[index]), Exact(rhs[index]));
        }
        else if (operation == "number-field.quadratic.inspect")
        {
            SetColumns("Prime", "Ideal factor", "Exponent", "Residue degree", "Norm");
            foreach (var split in value["splitting"]!.AsArray())
            {
                var item = split!.AsObject(); var index = 0;
                foreach (var factor in item["factors"]!.AsArray())
                {
                    var part = factor!.AsObject();
                    Row(item["prime"]!.ToString(), (++index).ToString(), part["exponent"]!.ToString(),
                        part["residueDegree"]!.ToString(), part["norm"]!.ToString());
                }
            }
        }
        else throw new InvalidDataException("invalid-result: Unsupported exact operation.");
        if (rows.Count > SageOutputManifest.MaxRowsPerArtifact)
            throw new InvalidDataException("limit-exceeded: Table has too many rows.");
        return new JsonObject { ["schemaVersion"] = 1, ["kind"] = "sage-result-table", ["runId"] = result["runId"]!.GetValue<string>(),
            ["operation"] = operation, ["columns"] = columns, ["rows"] = rows };
    }
    private readonly record struct Fraction(BigInteger N, BigInteger D)
    {
        public static Fraction Make(BigInteger n, BigInteger d)
        {
            if (d.IsZero) throw new InvalidDataException("invalid-result: Zero denominator.");
            var gcd = BigInteger.GreatestCommonDivisor(n, d);
            if (d.Sign < 0) gcd = -gcd;
            return new(n / gcd, d / gcd);
        }
        public override string ToString() => D.IsOne ? N.ToString() : N + "/" + D;
    }
    private static JsonObject PolynomialSamples(JsonObject result, bool dense)
    {
        var coefficients = result["result"]!["coefficients"]!.AsArray()
            .Select(item => Fraction.Make(BigInteger.Parse(item!["numerator"]!.GetValue<string>()),
                BigInteger.Parse(item["denominator"]!.GetValue<string>()))).ToArray();
        if (coefficients.Length is < 2 or > 7) throw new InvalidDataException("invalid-result: Polynomial degree is out of bounds.");
        var rows = new JsonArray();
        var half = dense ? 512 : 16;
        var denominator = dense ? 64 : 4;
        for (var index = -half; index <= half; index++)
        {
            var x = Fraction.Make(index, denominator); var y = Fraction.Make(0, 1);
            foreach (var coefficient in coefficients.Reverse())
                y = Fraction.Make(y.N * x.N * coefficient.D + coefficient.N * y.D * x.D, y.D * x.D * coefficient.D);
            rows.Add(new JsonArray(x.ToString(), y.ToString()));
        }
        return new JsonObject { ["schemaVersion"] = 1, ["kind"] = dense ? "sage-polynomial-grid" : "sage-polynomial-samples",
            ["runId"] = result["runId"]!.GetValue<string>(),
            ["domain"] = dense ? "x=-8..8; step=1/64" : "x=-4..4; step=1/4",
            ["columns"] = new JsonArray("x", "f(x)"), ["rows"] = rows };
    }
    private static JsonObject Plot(JsonObject result) => PolynomialSamples(result, false);
    private static JsonObject Grid(JsonObject result) => PolynomialSamples(result, true);
    private static JsonObject Descriptor(string id, string path, string view, byte[] bytes, int rows, int items) => new()
    {
        ["id"] = id, ["path"] = path, ["mediaType"] = "application/json", ["viewType"] = view,
        ["schemaVersion"] = 1, ["bytes"] = bytes.Length, ["rowCount"] = rows, ["itemCount"] = items,
        ["sha256"] = Hash(bytes), ["preview"] = new JsonObject { ["mode"] = items <= 100 ? "inline" : "paged", ["pageSize"] = 100 }
    };
    public static string WriteExact(string directory, string runId)
    {
        var request = Read(directory, "exact/request.json", 65536);
        var source = Read(directory, "exact/results.json", 1048576);
        var result = JsonNode.Parse(source)!.AsObject();
        if (result["runId"]?.GetValue<string>() != runId || result["recipeId"]?.GetValue<string>() != "sage.exact.v1"
            || result["state"]?.GetValue<string>() != "succeeded") throw new InvalidDataException("source-mismatch: Exact result identity or state differs.");
        var operation = result["operation"]!.GetValue<string>();
        SageExactContract.ValidateResult(JsonSerializer.SerializeToElement(result), operation);
        var table = Table(result); var tableBytes = Encoding.UTF8.GetBytes(table.ToJsonString(Json) + "\n");
        var artifacts = new JsonArray(Descriptor("typed-result", "exact/results.json", "typed-result", source, 0, 1),
            Descriptor("result-table", "views/result-table.json", "table", tableBytes, table["rows"]!.AsArray().Count, table["rows"]!.AsArray().Count));
        if (source.Length + tableBytes.Length > SageOutputManifest.MaxRunBytes) throw new InvalidDataException("limit-exceeded: Run artifacts exceed 64 MiB.");
        Create(Path.Combine(directory, "views", "result-table.json"), tableBytes);
        if (operation == "polynomial.factor")
        {
            var plot = Plot(result); var bytes = Encoding.UTF8.GetBytes(plot.ToJsonString(Json) + "\n");
            if (bytes.Length > SageOutputManifest.MaxArtifactBytes || source.Length + tableBytes.Length + bytes.Length > SageOutputManifest.MaxRunBytes)
                throw new InvalidDataException("limit-exceeded: Plot artifact exceeds the manifest bounds.");
            Create(Path.Combine(directory, "views", "polynomial-samples.json"), bytes);
            artifacts.Add(Descriptor("polynomial-samples", "views/polynomial-samples.json", "plot-2d", bytes, 33, 33));
            var grid = Grid(result); var gridBytes = Encoding.UTF8.GetBytes(grid.ToJsonString(Json) + "\n");
            if (gridBytes.Length > SageOutputManifest.MaxArtifactBytes
                || source.Length + tableBytes.Length + bytes.Length + gridBytes.Length > SageOutputManifest.MaxRunBytes)
                throw new InvalidDataException("limit-exceeded: Dense polynomial grid exceeds the manifest bounds.");
            Create(Path.Combine(directory, "views", "polynomial-grid.json"), gridBytes);
            artifacts.Add(Descriptor("polynomial-grid", "views/polynomial-grid.json", "table", gridBytes, 1025, 1025));
        }
        var manifest = new JsonObject
        {
            ["schemaVersion"] = 1, ["kind"] = "sage-output-manifest", ["runId"] = runId,
            ["runtimeId"] = "sage-wsl", ["recipeId"] = "sage.exact.v1",
            ["source"] = new JsonObject { ["requestPath"] = "exact/request.json", ["requestSha256"] = Hash(request),
                ["resultPath"] = "exact/results.json", ["resultSha256"] = Hash(source) },
            ["limits"] = new JsonObject { ["maxArtifacts"] = SageOutputManifest.MaxArtifacts,
                ["maxArtifactBytes"] = SageOutputManifest.MaxArtifactBytes, ["maxRunBytes"] = SageOutputManifest.MaxRunBytes,
                ["maxRowsPerArtifact"] = SageOutputManifest.MaxRowsPerArtifact, ["maxItemsPerArtifact"] = SageOutputManifest.MaxItemsPerArtifact,
                ["maxPreviewItems"] = SageOutputManifest.MaxPreviewItems }, ["artifacts"] = artifacts
        };
        SageOutputManifest.Parse(JsonSerializer.SerializeToElement(manifest), runId);
        var manifestBytes = Encoding.UTF8.GetBytes(manifest.ToJsonString(Json) + "\n");
        Create(Path.Combine(directory, ManifestName), manifestBytes);
        return Hash(manifestBytes);
    }
    private static JsonObject Geometry(JsonObject result, bool extended = true)
    {
        var value = result["result"]!.AsObject();
        var geometry = new JsonObject { ["schemaVersion"] = extended ? 2 : 1, ["kind"] = "sage-surface-geometry",
            ["runId"] = result["runId"]!.GetValue<string>(), ["fixture"] = "paraboloid", ["gridSize"] = 9,
            ["vertices"] = value["vertices"]!.DeepClone(), ["triangles"] = value["triangles"]!.DeepClone() };
        if (extended)
        {
            geometry["units"] = "dimensionless";
            geometry["bounds"] = new JsonObject { ["x"] = new JsonArray("-2", "2"), ["y"] = new JsonArray("-2", "2"),
                ["z"] = new JsonArray("0", "8") };
            geometry["camera"] = new JsonObject { ["azimuthDegrees"] = 35, ["elevationDegrees"] = 42, ["zoomPercent"] = 82 };
        }
        return geometry;
    }
    public static string WriteSurface(string directory, string runId)
    {
        var request = Read(directory, "surface/request.json", 8192);
        var source = Read(directory, "surface/results.json", 1048576);
        var result = JsonNode.Parse(source)!.AsObject();
        SageSurfaceContract.ValidateResult(JsonSerializer.SerializeToElement(result), runId);
        var geometry = Geometry(result);
        var bytes = Encoding.UTF8.GetBytes(geometry.ToJsonString(Json) + "\n");
        if (source.Length + bytes.Length > SageOutputManifest.MaxRunBytes || bytes.Length > SageOutputManifest.MaxArtifactBytes)
            throw new InvalidDataException("limit-exceeded: Geometry exceeds the manifest bounds.");
        Create(Path.Combine(directory, "views", "surface-geometry.json"), bytes);
        var geometryDescriptor = Descriptor("surface-geometry", "views/surface-geometry.json", "geometry-3d", bytes, 81, 81);
        geometryDescriptor["schemaVersion"] = 2;
        var manifest = new JsonObject
        {
            ["schemaVersion"] = 1, ["kind"] = "sage-output-manifest", ["runId"] = runId,
            ["runtimeId"] = "sage-wsl", ["recipeId"] = "sage.surface.v1",
            ["source"] = new JsonObject { ["requestPath"] = "surface/request.json", ["requestSha256"] = Hash(request),
                ["resultPath"] = "surface/results.json", ["resultSha256"] = Hash(source) },
            ["limits"] = new JsonObject { ["maxArtifacts"] = SageOutputManifest.MaxArtifacts,
                ["maxArtifactBytes"] = SageOutputManifest.MaxArtifactBytes, ["maxRunBytes"] = SageOutputManifest.MaxRunBytes,
                ["maxRowsPerArtifact"] = SageOutputManifest.MaxRowsPerArtifact, ["maxItemsPerArtifact"] = SageOutputManifest.MaxItemsPerArtifact,
                ["maxPreviewItems"] = SageOutputManifest.MaxPreviewItems },
            ["artifacts"] = new JsonArray(Descriptor("typed-result", "surface/results.json", "typed-result", source, 0, 1),
                geometryDescriptor)
        };
        SageOutputManifest.Parse(JsonSerializer.SerializeToElement(manifest), runId);
        var manifestBytes = Encoding.UTF8.GetBytes(manifest.ToJsonString(Json) + "\n");
        Create(Path.Combine(directory, ManifestName), manifestBytes);
        return Hash(manifestBytes);
    }
    public static JsonObject Verify(string directory, string runId, JsonElement savedRoot)
    {
        var path = Path.Combine(directory, ManifestName);
        if (!File.Exists(path)) return new JsonObject { ["state"] = "legacy", ["reasons"] = new JsonArray("No output manifest was saved for this older run.") };
        try
        {
            var bytes = Read(directory, ManifestName, 1048576);
            if (savedRoot.TryGetProperty("outputManifestSha256", out var expected) && expected.GetString() != Hash(bytes))
                throw new InvalidDataException("manifest-changed: Manifest hash differs from the saved run.");
            var manifest = SageOutputManifest.Parse(JsonDocument.Parse(bytes).RootElement, runId);
            if (manifest.GetProperty("recipeId").GetString() != savedRoot.GetProperty("recipeId").GetString())
                throw new InvalidDataException("source-mismatch: Manifest recipe differs from the run.");
            var source = manifest.GetProperty("source");
            var surface = manifest.GetProperty("recipeId").GetString() == "sage.surface.v1";
            if (source.GetProperty("requestPath").GetString() != (surface ? "surface/request.json" : "exact/request.json")
                || source.GetProperty("resultPath").GetString() != (surface ? "surface/results.json" : "exact/results.json"))
                throw new InvalidDataException("source-mismatch: Manifest source paths differ from the recipe.");
            foreach (var name in new[] { "request", "result" })
            {
                var file = Read(directory, source.GetProperty(name + "Path").GetString()!, SageOutputManifest.MaxArtifactBytes);
                if (Hash(file) != source.GetProperty(name + "Sha256").GetString())
                    throw new InvalidDataException("artifact-changed: " + name + " source hash differs.");
            }
            using var requestDocument = JsonDocument.Parse(Read(directory, source.GetProperty("requestPath").GetString()!, surface ? 8192 : 65536));
            var request = requestDocument.RootElement;
            if (request.GetProperty("runId").GetString() != runId || request.GetProperty("recipeId").GetString() != manifest.GetProperty("recipeId").GetString())
                throw new InvalidDataException("source-mismatch: Typed request identity differs from the run.");
            if (surface)
            {
                if (request.GetProperty("operation").GetString() != "surface.sample") throw new InvalidDataException("source-mismatch: Surface operation differs.");
                SageSurfaceContract.ValidateParameters(request.GetProperty("parameters"));
            }
            else SageExactContract.Parse(request.GetProperty("operation").GetString()!, request.GetProperty("parameters"));
            var exact = JsonNode.Parse(Read(directory, source.GetProperty("resultPath").GetString()!, 1048576))!.AsObject();
            if (!JsonNode.DeepEquals(exact["result"], JsonNode.Parse(savedRoot.GetProperty("result").GetRawText()))
                || exact["operation"]!.GetValue<string>() != savedRoot.GetProperty("operation").GetString())
                throw new InvalidDataException("source-mismatch: Desktop result differs from the exact source result.");
            if (surface) SageSurfaceContract.ValidateResult(JsonSerializer.SerializeToElement(exact), runId);
            else SageExactContract.ValidateResult(JsonSerializer.SerializeToElement(exact), exact["operation"]!.GetValue<string>());
            var listed = manifest.GetProperty("artifacts").EnumerateArray().ToArray();
            var expectedArtifacts = surface
                ? new[] { ("surface/results.json", "typed-result"), ("views/surface-geometry.json", "geometry-3d") }
                : exact["operation"]!.GetValue<string>() == "polynomial.factor"
                    ? listed.Length == 3
                        ? new[] { ("exact/results.json", "typed-result"), ("views/result-table.json", "table"), ("views/polynomial-samples.json", "plot-2d") }
                        : new[] { ("exact/results.json", "typed-result"), ("views/result-table.json", "table"),
                            ("views/polynomial-samples.json", "plot-2d"), ("views/polynomial-grid.json", "table") }
                    : new[] { ("exact/results.json", "typed-result"), ("views/result-table.json", "table") };
            if (listed.Length != expectedArtifacts.Length || listed.Where((item, index) =>
                    item.GetProperty("path").GetString() != expectedArtifacts[index].Item1
                    || item.GetProperty("viewType").GetString() != expectedArtifacts[index].Item2
                    || item.GetProperty("mediaType").GetString() != "application/json").Any())
                throw new InvalidDataException("view-mismatch: Artifact set differs from the registered recipe.");
            long total = 0;
            foreach (var artifact in manifest.GetProperty("artifacts").EnumerateArray())
            {
                var relative = artifact.GetProperty("path").GetString()!;
                var file = Read(directory, relative, SageOutputManifest.MaxArtifactBytes);
                total += file.Length;
                if (total > SageOutputManifest.MaxRunBytes) throw new InvalidDataException("limit-exceeded: Run byte limit exceeded.");
                if (file.Length != artifact.GetProperty("bytes").GetInt64() || Hash(file) != artifact.GetProperty("sha256").GetString())
                    throw new InvalidDataException("artifact-changed: " + relative + " length or hash differs.");
                var view = artifact.GetProperty("viewType").GetString();
                if (view is "table" or "plot-2d" or "geometry-3d")
                {
                    var expectedView = relative == "views/polynomial-grid.json" ? Grid(exact) : view switch { "table" => Table(exact), "plot-2d" => Plot(exact),
                        _ => Geometry(exact, artifact.GetProperty("schemaVersion").GetInt32() == 2) };
                    var parsed = JsonNode.Parse(file);
                    if (!JsonNode.DeepEquals(parsed, expectedView))
                        throw new InvalidDataException("view-mismatch: " + relative + " no longer derives from the exact result.");
                    var rows = parsed![view == "geometry-3d" ? "vertices" : "rows"]!.AsArray().Count;
                    if (rows != artifact.GetProperty("rowCount").GetInt32() || rows != artifact.GetProperty("itemCount").GetInt32())
                        throw new InvalidDataException("view-mismatch: " + relative + " row count differs.");
                }
            }
            return new JsonObject { ["state"] = "current", ["reasons"] = new JsonArray(), ["artifactCount"] = manifest.GetProperty("artifacts").GetArrayLength(),
                ["manifestSha256"] = Hash(bytes) };
        }
        catch (Exception error) when (error is IOException or InvalidOperationException or InvalidDataException or JsonException or UnauthorizedAccessException or KeyNotFoundException or FormatException)
        {
            return new JsonObject { ["state"] = "invalid", ["reasons"] = new JsonArray(error.Message.Length > 300 ? error.Message[..300] : error.Message) };
        }
    }

    private static (JsonElement Manifest, JsonElement Artifact, JsonElement Table, string ManifestHash) VerifiedTable(
        string directory, string runId, JsonElement savedRoot, string artifactId)
    {
        if (artifactId is not ("result-table" or "polynomial-samples" or "polynomial-grid"))
            throw new InvalidDataException("unknown-view: Only registered exact tables can be paged.");
        var verification = Verify(directory, runId, savedRoot);
        if (verification["state"]?.GetValue<string>() != "current")
            throw new InvalidDataException("output-invalid: " + string.Join("; ", verification["reasons"]!.AsArray().Select(x => x!.GetValue<string>())));
        var manifestBytes = Read(directory, ManifestName, 1048576);
        var manifest = SageOutputManifest.Parse(JsonDocument.Parse(manifestBytes).RootElement, runId);
        var artifact = manifest.GetProperty("artifacts").EnumerateArray()
            .FirstOrDefault(item => item.GetProperty("id").GetString() == artifactId);
        if (artifact.ValueKind == JsonValueKind.Undefined)
            throw new InvalidDataException("unknown-view: The requested table is unavailable for this run.");
        var bytes = Read(directory, artifact.GetProperty("path").GetString()!, SageOutputManifest.MaxArtifactBytes);
        if (Hash(bytes) != artifact.GetProperty("sha256").GetString())
            throw new InvalidDataException("artifact-changed: Table hash differs after verification.");
        var table = JsonDocument.Parse(bytes).RootElement.Clone();
        return (manifest, artifact, table, Hash(manifestBytes));
    }

    private static (string[][] Rows, string[] Columns, int Total) TableRows(JsonElement table, string filter, int? sortColumn, bool descending)
    {
        if (filter.Length > 128 || filter.Any(char.IsControl)) throw new InvalidDataException("invalid-filter: Use at most 128 printable characters.");
        var columns = table.GetProperty("columns").EnumerateArray().Select(x => x.GetString()!).ToArray();
        if (sortColumn is < 0 || sortColumn >= columns.Length) throw new InvalidDataException("invalid-sort: Column is outside the saved table.");
        var rows = table.GetProperty("rows").EnumerateArray().Select(row => row.EnumerateArray().Select(cell => cell.GetString()!).ToArray())
            .Where(row => filter.Length == 0 || row.Any(cell => cell.Contains(filter, StringComparison.OrdinalIgnoreCase))).ToArray();
        if (sortColumn is int index)
            rows = rows.Select((row, ordinal) => (row, ordinal)).OrderBy(item => item, Comparer<(string[] row, int ordinal)>.Create((left, right) =>
            {
                var comparison = CompareCell(left.row[index], right.row[index]);
                return comparison == 0 ? left.ordinal.CompareTo(right.ordinal) : descending ? -comparison : comparison;
            })).Select(item => item.row).ToArray();
        return (rows, columns, rows.Length);
    }

    private static int CompareCell(string left, string right)
    {
        static bool FractionValue(string text, out BigInteger numerator, out BigInteger denominator)
        {
            var parts = text.Split('/'); numerator = BigInteger.Zero; denominator = BigInteger.One;
            if (parts.Length is < 1 or > 2 || !BigInteger.TryParse(parts[0], out numerator)) return false;
            if (parts.Length == 2 && (!BigInteger.TryParse(parts[1], out denominator) || denominator <= 0)) return false;
            return true;
        }
        if (FractionValue(left, out var a, out var b) && FractionValue(right, out var c, out var d))
            return (a * d).CompareTo(c * b);
        return StringComparer.OrdinalIgnoreCase.Compare(left, right);
    }

    public static JsonObject ReadTablePage(string directory, string runId, JsonElement savedRoot, string artifactId,
        int page, int pageSize, string filter = "", int? sortColumn = null, bool descending = false)
    {
        if (page < 0 || page > SageOutputManifest.MaxRowsPerArtifact || pageSize is < 1 or > 100)
            throw new InvalidDataException("invalid-page: Page must be nonnegative and size must be 1–100.");
        var (manifest, artifact, table, manifestHash) = VerifiedTable(directory, runId, savedRoot, artifactId);
        var (rows, columns, total) = TableRows(table, filter, sortColumn, descending);
        var pageCount = Math.Max(1, (total + pageSize - 1) / pageSize);
        if (page >= pageCount) throw new InvalidDataException("invalid-page: Page is outside the filtered table.");
        var response = new JsonObject { ["runId"] = runId, ["artifactId"] = artifactId, ["operation"] = savedRoot.GetProperty("operation").GetString(),
            ["page"] = page, ["pageSize"] = pageSize, ["pageCount"] = pageCount, ["rowCount"] = total,
            ["savedRowCount"] = artifact.GetProperty("rowCount").GetInt32(), ["filter"] = filter,
            ["sortColumn"] = sortColumn, ["descending"] = descending, ["manifestSha256"] = manifestHash,
            ["artifactSha256"] = artifact.GetProperty("sha256").GetString(), ["columns"] = new JsonArray(columns.Select(x => (JsonNode?)JsonValue.Create(x)).ToArray()) };
        var outputRows = new JsonArray();
        foreach (var row in rows.Skip(page * pageSize).Take(pageSize))
            outputRows.Add(new JsonArray(row.Select(x => (JsonNode?)JsonValue.Create(x)).ToArray()));
        response["rows"] = outputRows;
        return response;
    }

    public static JsonObject ExportTable(string directory, string runId, JsonElement savedRoot, string artifactId,
        string format, string exportRoot, string filter = "", int? sortColumn = null, bool descending = false)
    {
        if (format is not ("csv" or "tsv")) throw new InvalidDataException("invalid-format: Choose CSV or TSV.");
        var (_, artifact, table, manifestHash) = VerifiedTable(directory, runId, savedRoot, artifactId);
        var (rows, columns, total) = TableRows(table, filter, sortColumn, descending);
        static string Csv(string cell) => "\"" + cell.Replace("\"", "\"\"") + "\"";
        var delimiter = format == "csv" ? "," : "\t";
        string Line(IEnumerable<string> cells) => string.Join(delimiter, cells.Select(cell => format == "csv" ? Csv(cell) : cell));
        if (format == "tsv" && rows.Prepend(columns).SelectMany(row => row).Any(cell => cell.IndexOfAny(['\t', '\r', '\n']) >= 0))
            throw new InvalidDataException("invalid-export: Saved cells contain TSV control characters.");
        var content = string.Join("\r\n", rows.Prepend(columns).Select(Line)) + "\r\n";
        var bytes = new UTF8Encoding(false).GetBytes(content);
        if (bytes.Length > 32 * 1024 * 1024) throw new InvalidDataException("limit-exceeded: Export exceeds 32 MiB.");
        Directory.CreateDirectory(exportRoot);
        var stem = $"sage-{runId}-{artifactId}-{Guid.NewGuid():N}";
        var path = Path.Combine(exportRoot, stem + "." + format);
        Create(path, bytes);
        var provenance = new JsonObject { ["schemaVersion"] = 1, ["kind"] = "sage-table-export",
            ["runId"] = runId, ["artifactId"] = artifactId, ["format"] = format, ["rowCount"] = total,
            ["filter"] = filter, ["sortColumn"] = sortColumn, ["descending"] = descending,
            ["manifestSha256"] = manifestHash, ["artifactSha256"] = artifact.GetProperty("sha256").GetString(), ["exportSha256"] = Hash(bytes) };
        var provenancePath = Path.Combine(exportRoot, stem + ".provenance.json");
        Create(provenancePath, new UTF8Encoding(false).GetBytes(provenance.ToJsonString(Json) + "\n"));
        return new JsonObject { ["runId"] = runId, ["path"] = path, ["provenancePath"] = provenancePath,
            ["bytes"] = bytes.Length, ["rowCount"] = total, ["sha256"] = Hash(bytes), ["format"] = format };
    }
}
