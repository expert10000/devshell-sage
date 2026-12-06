# Standalone Sage extension app roadmap

Updated: 2026-12-06. Home: `expert10000/devshell-sage`.

## Product boundary

DevShell Sage is a Windows desktop app for bounded exact SageMath work in WSL, with an optional pinned Jupyter consumer. It must build, launch, run jobs, verify saved evidence, and show History without a MATH3D checkout or process. Later, MATH3D will consume a versioned local Sage service through an optional adapter. The desktop app and service share the typed worker and qualification rules; MATH3D does not load Sage or execute arbitrary expressions.

The app remains useful when MATH3D is absent. A missing WSL/Sage installation has an actionable state; a missing Jupyter environment disables only notebook actions. Integration discovery must distinguish a working transport from a qualified capability.

## Current starting point

- The separate Sage repo builds and runs. Its UI opens on SageMath Tests and provides typed `rational.add`, `polynomial.factor`, `matrix.solve`, and fixed `number-field.quadratic.inspect` operations, managed jobs, Stop, artifacts, and History.
- The 12-case managed L3 suite and two-process L4 reproduction are implemented. The fixed `1/3 + 1/6 = 1/2` notebook consumer has a current managed L5 record in the local History at commit `ca0c1a9`. Other operations have no managed L5 consumer qualification.
- The Sage exact localhost broker is a candidate transport limited to the fixed qualification cases. It has cancellation, hash checks, and restart recovery, but no qualified release or promotion bundle.
- CGAL and VTK desktop providers have been removed. The copied launcher still contains Gmsh, Python, mesh UI, historical broker code, Math3D launch actions, and broad workspace features. This is the main obstacle to a small independent Sage app.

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

### S3. Package and qualify the standalone app

1. Produce a versioned Windows package from a clean checkout with pinned .NET/npm dependencies and an artifact manifest. Document WSL/Sage and optional Jupyter prerequisites.
2. Run CI for schema, worker, frontend, desktop build, cancellation, and saved-evidence verification. Run live Windows/WSL acceptance on the supported host for L3, L4, and each claimed L5 consumer.
3. Verify first launch, restart, upgrade, missing dependency, changed source, changed notebook, and corrupt evidence behavior from the installed package.
4. Define release identity and signing separately from local SHA-256 seals. Publish a qualified release only after a fresh installed-package audit; keep candidate broker discovery and promotion disabled until that gate passes.

**Exit:** A user can install, launch, and use Sage without DevShell Launcher or MATH3D. A release report identifies exact supported operations, fixtures, environment, package hash, and current qualification levels.

### S4. Expose a local integration contract

1. Extract the Sage candidate broker profile from the historical mesh broker into a Sage-only local service. Keep a versioned discovery, submit, status, cancel, and artifact API; bind to loopback and use explicit process ownership and access control.
2. Discovery returns operation ID, schema version, bounds, and status (`candidate` or qualified), with evidence IDs. Requests carry typed data, correlation ID, and timeout; responses carry typed results, diagnostic codes, source/runtime identity, and artifact hashes.
3. Add a client package and contract fixtures that work without MATH3D. Cover malformed requests, oversized inputs, concurrent jobs, cancellation, restart, artifact tampering, and version mismatch.
4. Do not equate transport acceptance with capability promotion. Define a separate release/bundle verification step before qualified discovery can be emitted.

**Exit:** An independent test client completes and cold-verifies the four bounded operations through the installed local service. Candidate discovery stays candidate until its release gate is met.

### S5. Add an optional MATH3D adapter

1. In MATH3D, add a small adapter against the published Sage contract, not against DevShell UI files or private run directories. Keep Sage integration opt-in and tolerate service absence.
2. Map only requested exact capabilities and typed values. Show provenance and errors in MATH3D; never silently convert exact rationals to floating point or accept arbitrary Sage code.
3. Test contract compatibility against a fake service, then run end-to-end with the installed Sage service and a fresh MATH3D checkout. Check cancellation, restart, stale evidence, changed artifacts, and unsupported operations.
4. Promote each capability separately after both the Sage release and MATH3D consumer checks pass and a signed integration bundle pins both versions. Preserve rollback to the prior adapter/service pair.

**Exit:** MATH3D can use explicitly qualified Sage capabilities while DevShell Sage still runs independently. A passing integration test alone does not certify unrelated Sage or MATH3D operations.

## Immediate next implementation batch

Start S1 with a dependency inventory and a small deletion slice: remove the Gmsh/Python scientific runtime cards and actions, then build and open the Sage UI. Commit that slice before removing the historical mesh broker. This keeps failures attributable and leaves the current L5 record as a known baseline for the required requalification.
