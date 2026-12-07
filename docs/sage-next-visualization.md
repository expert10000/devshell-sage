# S3: Sage prompt, larger outputs, and result views

Updated: 2026-12-07. This is the next standalone Sage stage after S1/S2. The exact v1 operation package stays unchanged; prompts, output artifacts, and views get separately versioned contracts. This stage precedes packaging, local service integration, and the optional Math3D adapter in the [standalone roadmap](standalone-sage-extension-roadmap.md). The [next ten commits](sage-next-ten-commits.md) set the bounded delivery sequence.

**Implementation status:** The command workbench opens with a valid polynomial example and matching advanced typed data; opening the page does not execute it. A searchable library offers 74 copyable commands across the four exact operations, grouped into arithmetic, polynomials, matrices, and fields. It has category filters and up to 16 local favorites. Terminal prompts, code fences, aliases, literal MATLAB-like polynomial and matrix forms, and labeled or bracketed inputs resolve to typed requests; pasted multi-command blocks are rejected. The adjacent output pane shows Summary, Table, 2D plot (when applicable), and Raw data tabs. The 2D view has grid labels, a marked sample, and an exact-value inspector for its 33 rational samples. Recent-command recall/search/completion and read-only presentation remain available. History scrolls to the selected saved result. The [output manifest v1 contract](../contracts/sage_output_v1/README.md) is defined and checked in three languages, but runs do not write it yet; large-artifact and plot verification remain future gates. The current four operations have no spatial 3D result.

## Interaction references

- [Windows Terminal's command palette](https://learn.microsoft.com/en-us/windows/terminal/command-palette) suggests discoverable actions and keyboard access. The Sage prompt groups its literal command examples and previews each typed request before execution.
- [MATLAB Command History](https://www.mathworks.com/help/matlab/ref/commandhistory.html) suggests recall, favorites, and search across sessions; the [Live Editor](https://www.mathworks.com/help/matlab/matlab_prog/live-editor-introduction.html) suggests keeping output next to the input that produced it. Sage keeps saved run IDs and exact values visible in each result board.
- MATLAB's documented symbolic [factor](https://www.mathworks.com/help/symbolic/sym.factor.html) and [matrix left division](https://www.mathworks.com/help/symbolic/sym.mldivide.html) forms motivate familiar literal spelling. The prompt resolves only bounded coefficients, matrix entries, and right-hand sides to the exact v1 package. Variables, assignment, general symbolic expressions, and scripts remain rejected.
- Continue toward a searchable command palette, a scrollable stream of prompt/result cards, and pinned result boards after the artifact manifest can cold-verify larger outputs. Keep prompt history separate from run evidence so recalling text never implies that it ran.

## 1. Guided Sage prompt

- Let a user describe a task in plain language or choose a guided form. Resolve it to one of the four registered operations and bounded typed parameters. Show an editable request preview, exact input limits, and the expected result shape before Run.
- Keep the copyable command library tied to resolver checks. Pasted terminal prompts and Markdown snippets must produce one reviewed typed request; several pasted commands require an explicit future batch design and never execute implicitly.
- For an ambiguous or unsupported request, ask for a specific choice or return a typed rejection. Never send prompt text to Sage, Python, a notebook cell, or a shell. Only the reviewed version 1 request crosses the worker boundary.
- Save the prompt, resolved request, and rejection or run ID as separate UI provenance. Editing the prompt cannot silently change a completed run.

## 2. Large outputs and tables

- Define a versioned artifact manifest with content type, schema version, byte count, row/item count, SHA-256, source run ID, and preview policy. Enforce per-artifact and per-run limits before promotion into an immutable run directory.
- Keep the desktop responsive with a bounded first preview, pagination or virtualization, progress, and explicit open/export actions. History validates the full saved artifact and manifest before rendering any preview. A changed, missing, or oversize artifact gets a precise state.
- Choose a table for row-shaped results such as factors, matrix entries/solutions, and field splitting records. Preserve exact rational numerator/denominator strings; show units and labels where defined. Bound sort/filter and CSV/TSV export, and include the source run and artifact hash in exported metadata.
- Keep the raw typed result available beside every designed view. Presentation formatting never rounds or replaces the exact source value.

## 3. 2D and 3D when the result calls for them

- Start 2D with the pinned polynomial result. Define a finite rational sample grid, domain, and point count. Save samples and an SVG/Canvas view with hashes; cold verification recomputes the sample relation to the saved polynomial. Add axes, labels, accessible colors, zoom, and a table of samples. A plot is optional for results better read as exact values or a table.
- Start 3D only after selecting a concrete spatial Sage operation and fixture. Specify coordinate units, finite bounds, vertex/triangle or point caps, camera defaults, and a deterministic portable artifact. A cold verifier checks geometry against its typed source and hashes. The present four exact operations do not justify a general 3D panel or a 3D qualification claim.
- Select a default view from the result schema: exact value, table, 2D plot, or 3D scene. Users can switch among applicable views without rerunning Sage. Unsupported views stay absent rather than displaying decorative geometry.

## 4. Design and presentation

- Build a result board that combines a short explanation, exact values, tables, plots, diagnostics, and provenance. Use clear hierarchy, captions, readable mathematics, keyboard access, and layouts that work in a narrow window and full screen.
- Add a read-only presentation mode for a saved verified result. It hides editing controls, keeps qualification and stale reasons visible, and never starts a job on open.
- Export a portable report with a versioned manifest and hashes for every included view. Start with deterministic HTML/SVG; add PDF or bitmap export only when rendering and cold-open checks are in place. Presentation and export are consumers of verified evidence, not new mathematical qualifications.

## Delivery order and gates

1. Prompt resolver and preview, with positive, ambiguous, unsupported, oversized, and executable-text rejection checks.
2. Artifact manifest, paging, table rendering, and exact-value export. Test large but bounded outputs, cancellation, changed artifact, missing artifact, and cold reopen.
3. Polynomial 2D consumer and designed result board; verify saved samples, plots, and table against one pinned source result.
4. Read-only presentation and portable report from cold-verified artifacts.
5. Select a spatial Sage fixture, then implement and qualify its bounded 3D consumer. Do not use the 3D view as a release gate before that fixture exists.

**Exit:** A fresh clone can guide a bounded exact request, browse and export a large saved table, and reopen a verified 2D result and presentation. A 3D view ships only with its own source fixture, artifact bounds, and cold verifier. Prompt and view evidence remain separate from Sage exact L3/L4 and notebook L5 records.
