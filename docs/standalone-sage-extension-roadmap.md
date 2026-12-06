# Standalone Sage extension app roadmap

Updated: 2026-12-06. Home: `expert10000/devshell-sage`.

## Product boundary

DevShell Sage is a Windows desktop app for bounded exact SageMath work in WSL, with an optional pinned Jupyter consumer. It must build, launch, run jobs, verify saved evidence, and show History without a MATH3D checkout or process. Later, MATH3D will consume a versioned local Sage service through an optional adapter. The desktop app and service share the typed worker and qualification rules; MATH3D does not load Sage or execute arbitrary expressions.

The app remains useful when MATH3D is absent. A missing WSL/Sage installation has an actionable state; a missing Jupyter environment disables only notebook actions. Integration discovery must distinguish a working transport from a qualified capability.

## Current starting point

- S1/S2 are delivered in the separate Sage repo at `272894f`. A fresh clone builds the frontend and .NET app without a MATH3D checkout or mesh toolchains. The UI provides four bounded exact operations, explicit setup checks, managed jobs, Stop, artifacts, and cold History.
- The 12-case managed L3 suite and two-process L4 reproduction pass live. After an app restart, rational, polynomial, and matrix notebook consumers each show current managed L5. Quadratic-field inspection remains L4 until a specific consumer and fixture exist. Older Sage evidence remains readable with precise source-drift reasons.
- The Sage exact localhost broker remains a candidate transport limited to fixed qualification cases. It has cancellation, hash checks, and restart recovery, but no qualified release or promotion bundle.

## Delivery order

### S1. Cut a Sage-only application boundary

1. Inventory source, packaged content, profiles, and tests by ownership: Sage/Jupyter, shared desktop infrastructure, and mesh/Math3D legacy. Record the dependency edges before deleting code.
2. Remove Gmsh and Python scientific providers, mesh panels/actions, mesh broker and release code, mesh fixtures/scripts, and copied Math3D launch defaults from this repo. Keep generic project, job, file, and browser support only where the Sage app uses it.
3. Give the app its own display name, icons, profile defaults, storage root, and build outputs. Remove `MATH3D_*` configuration names from Sage paths through a documented migration alias.
4. Make frontend and .NET builds succeed without mesh toolchains or a MATH3D checkout. Verify no runtime action references removed providers; preserve read-only opening of older Sage evidence.

**Exit:** A fresh clone builds and opens Sage Tests/History with only Sage-related scientific actions. Existing Sage L3/L4/L5 evidence still verifies or reports a precise migration reason. Requalify current evidence after any source or contract change.

### S2. Harden the independent Sage workflow

1. Move the four exact operations behind one versioned typed request/result package shared by desktop, worker, notebook handoff, and future service. Keep current input bounds, canonical rational serialization, diagnostic codes, and rejection of executable text.
2. Add setup/status UI for WSL distribution, Sage executable, Jupyter Python, and writable evidence root. Check each dependency independently; no install or probe starts merely by opening the app.
3. Keep owned process cancellation, timeout, restart recovery, immutable run directories, and cold History verification. Make stale versus unknown reasons visible beside every qualification.
4. Extend managed L5 consumer records to the already pinned polynomial and matrix notebooks, one bounded operation at a time. Add a quadratic-field consumer only after a concrete consumer and fixture are defined.

**Exit:** All four desktop operations have typed positive and rejection checks; rational L5 remains current after restart; each added L5 has its own saved notebook, lower-level dependency, tamper check, and drift check. No operation receives L5 merely because its notebook ran.

### S3. Guided results, larger artifacts, and presentation

1. Add a Sage prompt that helps users select an operation and enter bounded values. Show the resolved operation, typed parameters, expected output shape, and rejection before Run. A prompt may explain a request, but free text never becomes Sage/Python code or a notebook cell.
2. Introduce a versioned output manifest for results too large for the current inline JSON view. Keep full outputs in immutable run artifacts with hashes and explicit size, row, and item limits. Show paged or virtualized previews; History verifies the full artifact before reopening it.
3. Offer a table whenever the result has meaningful rows and columns. Preserve exact rational strings and provenance, with bounded sort/filter, copy, and CSV/TSV export. A table is a view of saved typed data, not a second calculation.
4. Choose visuals from the result's semantics: a 2D polynomial plot for a pinned polynomial fixture; a 3D surface or point cloud only after a concrete Sage operation, bounded fixture, and verifier are defined. Do not show an empty 3D panel for current results that have no spatial meaning.
5. Add a designed result board with captions, units, legible defaults, accessible colors, and responsive layout. A read-only presentation mode and export use the same verified tables and plots, with visible source/run identity and no implicit execution.

**Exit:** A guided request produces only a valid version 1 exact request or a typed rejection. Large artifacts and their table/plot/presentation views reopen from History with checked hashes and exact values. Each 2D or 3D consumer has its own fixture, bounds, and cold verifier; these views do not inherit L3/L4/L5 merely by rendering. See the [S3 detail plan](sage-next-visualization.md).

### S4. Package and qualify the standalone app

1. Produce a versioned Windows package from a clean checkout with pinned .NET/npm dependencies and an artifact manifest. Document WSL/Sage and optional Jupyter prerequisites.
2. Run CI for schema, worker, frontend, desktop build, cancellation, and saved-evidence verification. Run live Windows/WSL acceptance on the supported host for L3, L4, and each claimed L5 consumer.
3. Verify first launch, restart, upgrade, missing dependency, changed source, changed notebook, and corrupt evidence behavior from the installed package.
4. Define release identity and signing separately from local SHA-256 seals. Publish a qualified release only after a fresh installed-package audit; keep candidate broker discovery and promotion disabled until that gate passes.

**Exit:** A user can install, launch, and use Sage without DevShell Launcher or MATH3D. A release report identifies exact supported operations, fixtures, environment, package hash, and current qualification levels.

### S5. Expose a local integration contract

1. Extract the Sage candidate broker profile from the historical mesh broker into a Sage-only local service. Keep a versioned discovery, submit, status, cancel, and artifact API; bind to loopback and use explicit process ownership and access control.
2. Discovery returns operation ID, schema version, bounds, and status (`candidate` or qualified), with evidence IDs. Requests carry typed data, correlation ID, and timeout; responses carry typed results, diagnostic codes, source/runtime identity, and artifact hashes.
3. Add a client package and contract fixtures that work without MATH3D. Cover malformed requests, oversized inputs, concurrent jobs, cancellation, restart, artifact tampering, and version mismatch.
4. Do not equate transport acceptance with capability promotion. Define a separate release/bundle verification step before qualified discovery can be emitted.

**Exit:** An independent test client completes and cold-verifies the four bounded operations through the installed local service. Candidate discovery stays candidate until its release gate is met.

### S6. Add an optional MATH3D adapter

1. In MATH3D, add a small adapter against the published Sage contract, not against DevShell UI files or private run directories. Keep Sage integration opt-in and tolerate service absence.
2. Map only requested exact capabilities and typed values. Show provenance and errors in MATH3D; never silently convert exact rationals to floating point or accept arbitrary Sage code.
3. Test contract compatibility against a fake service, then run end-to-end with the installed Sage service and a fresh MATH3D checkout. Check cancellation, restart, stale evidence, changed artifacts, and unsupported operations.
4. Promote each capability separately after both the Sage release and MATH3D consumer checks pass and a signed integration bundle pins both versions. Preserve rollback to the prior adapter/service pair.

**Exit:** MATH3D can use explicitly qualified Sage capabilities while DevShell Sage still runs independently. A passing integration test alone does not certify unrelated Sage or MATH3D operations.

## Immediate next implementation batch

Start S3 with the prompt and result-view selection contract. Use the existing polynomial fixture for the first table and 2D plot, then add a bounded artifact manifest and presentation board. Choose and pin a genuinely spatial 3D fixture before implementing its view. After each source or contract change, rerun the affected Sage qualifications and cold History checks before claiming any current level.
