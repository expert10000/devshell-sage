namespace BatchLauncher;

// Old generic mesh paths still compile, but removed native providers cannot execute.
public partial class Form1
{
    private Task ScientificCgalExecuteAsync(ScientificJob job, string prefix, ScientificJob? processOwner = null) =>
        Task.FromException(new NotSupportedException("CGAL is not available in DevShell Sage."));
}

public static partial class ScientificQualificationRecords
{
    internal static bool CgalRepairOutputValid(string path) => false;
}
