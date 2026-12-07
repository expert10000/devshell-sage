# Sage output manifest v1

This sidecar describes saved views of a managed Sage run. It does not change `sage_exact_v1` requests, results, diagnostics, or qualification records. A successful exact run may gain `output-manifest.v1.json` in a later commit; older runs without it remain readable.

The source request and typed result keep their own SHA-256 identities. Every output artifact has a safe relative path, hash, media type, view type, byte count, row count, item count, and preview policy. The manifest limits are fixed: 16 artifacts, 16 MiB per artifact, 64 MiB total, 100,000 rows or items per artifact, and 100 items per preview page. A manifest is a declaration; History must still hash and inspect each file before displaying or exporting it.

`manifest.schema.json` is the wire shape. The Python, C#, and TypeScript validators enforce cross-field rules such as unique IDs and paths, total bytes, and the typed result artifact matching the source result hash. `fixtures/minimal.json` is a shape fixture, not evidence from a Sage calculation. No view inherits L3/L4/L5 from the presence of a manifest.
