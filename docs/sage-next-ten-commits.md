# Next ten Sage commits: verified views and bounded 3D

Updated: 2026-12-07. This sequence starts after the prefilled prompt, result tabs, and inspectable 2D preview. Each item is one reviewable commit with its own gate. The desktop exact v1 contract and existing L3/L4/L5 evidence remain separate from view qualification.

Status: commit 1 is implemented as a shared contract and rejection checks. Commit 2 is the first run-writing change; no existing run claims a manifest yet.

Prompt-focused follow-up: the user-facing library now provides 88 copyable commands in 15 task branches, local favorites, literal MATLAB-like polynomial and matrix forms, and guarded terminal/Markdown paste. This does not advance the manifest writer gate or add scientific operations.

| # | Proposed commit | Concrete change and gate |
|---|---|---|
| 1 | Define output manifest v1 | Add a typed manifest schema for run ID, source request and result hashes, content type, byte count, row/item count, view type, and schema version. Reject unknown versions and path traversal in contract checks. |
| 2 | Save immutable result artifacts | Have the Sage worker write the manifest and bounded result/table artifacts before promoting a run directory. Test oversize, partial write, cancellation, and atomic promotion. |
| 3 | Cold History verification | Verify the manifest and every referenced artifact hash before opening a saved view. Show precise missing, changed, oversized, and source-drift states beside the result. Test tampering after restart. |
| 4 | Page large tables | Load only bounded pages from verified artifacts; preserve exact rational strings and source/run identity. Add bounded sort/filter and CSV/TSV export from the saved data. Test first, middle, and final pages. |
| 5 | Qualify polynomial samples | Save the 33 exact points for the pinned polynomial domain x = −4…4 at step 1/4. Cold verification recomputes each point from the saved coefficients and rejects a changed point or domain. |
| 6 | Export the verified 2D view | Derive SVG, exact sample table, and a portable read-only report from the verified sample artifact. Check exported run ID, source hash, axes, and exact values after cold reopen. |
| 7 | Define a spatial Sage operation v2 | Add one typed `surface.sample` operation for the fixed fixture z = x² + y² on x,y = −2…2 at step 1/2. This gives 81 exact vertices and at most 128 triangles. Reject arbitrary expressions, altered grid, and nonfinite coordinates. |
| 8 | Save and verify geometry | Serialize exact coordinate strings, triangle indices, bounds, units, camera defaults, and hashes in a portable geometry artifact. Cold verifier checks topology, vertex count, and z = x² + y² independently of the renderer. |
| 9 | Render a bounded 3D view | Add a 3D tab only for a verified spatial result. Include orbit/reset controls, keyboard access, axes, a static 2D fallback, and a table of exact vertices. Opening or rotating the view never runs Sage. |
| 10 | Qualify and package the consumer | Add positive, rejection, tamper, drift, restart, and fresh-clone checks for the 3D consumer. Requalify affected Sage evidence and document the new level separately; do not infer L3/L4/L5 from rendering. |

The 3D fixture is deliberately a separate operation and contract version. Existing rational, factor, matrix, and field results continue to offer only views that match their semantics. Math3D integration follows this consumer through an explicit adapter and is outside these ten commits.
