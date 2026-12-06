# Sage app boundary inventory

Recorded: 2026-12-06. Baseline commit: `a131f86`.

| Ownership | Source | Packaged/runtime edge | Tests and evidence |
| --- | --- | --- | --- |
| Sage/Jupyter | `Form1.Scientific.Sage*.cs`, `ScientificQualificationRecords.Sage.cs`, `scientific-sage-*.py`, `sage_jupyter_handoff.py`, `ScientificSagePanel.tsx`, Sage schema and notebooks | Windows desktop starts bounded WSL worker; optional pinned Windows Jupyter Python executes and saves notebooks | Sage worker, reproduction, notebook, broker-contract, recovery and desktop checks; L3/L4 and rational L5 saved under `.scientific/runs` |
| Shared desktop | `Form1` project/repository/job/browser/file/navigation parts, `OwnedProcessJob`, WebView2 bridge, generic stores | .NET 8 WinForms and React assets; process ownership and profile-scoped job/history communication | Repository, workspace, terminal, browser and desktop checks that remain applicable to Sage |
| Mesh/Math3D legacy | `Form1.Scientific.Gmsh*`, `L5`–`L9`, mesh/Boolean/repair/interop partials; mesh qualification classes, workers, broker releases and fixtures | `BatchLauncher.csproj` still copies mesh tools/smoke content; registry still admits Gmsh/Python; `ScientificRuntimesWorkspace.tsx` still renders native runtime panels; desktop profiles still advertise Math3D actions | Mesh/typed-journey/Gmsh broker, product and release tests; historical evidence only |

## Dependency edges to cut

1. `Form1.Scientific.cs` dispatch references most mesh partial methods directly. Remove mesh dispatch before deleting those partials; preserve `status`, `history`, `qualification-summary`, `history-result`, `sage-recipe`, `stop`, and Sage artifact opening.
2. `ScientificRuntimesWorkspace.tsx` imports mesh panels and discovers runtimes from the report. Replace it with a Sage-only scientific workspace; trim `useScientificRuntime.ts` and History UI without losing read-only Sage evidence.
3. `ScientificQualificationRecords.cs` and `ScientificRunFingerprint.cs` combine Sage with mesh qualification and source lists. Extract Sage/common verification before removing mesh source; historical non-Sage records should return an explicit unsupported-provider reason.
4. `BatchLauncher.csproj`, `tools/scientific-broker`, `scientific/fixtures`, and `runtimes` include mesh packaging and test inputs. A Sage build must not copy, compile, or execute them.
5. Desktop profile JSON, `scripts.json`, and generic project defaults still contain Math3D launch actions. Replace the Sage default profile with a minimal portable profile; remove copied Math3D defaults, retaining generic project/job/file/browser support.
6. Sage distro selection currently reads `MATH3D_WSL_DISTRO` in C# and Python. Introduce `DEVSHELL_SAGE_WSL_DISTRO` first and read the old name only as a documented migration fallback. Existing saved evidence keeps its recorded distro identity.
7. `ScientificDataRoot` is repo-local `.scientific`. Add a Sage-specific configurable storage root with a migration reader for the prior location. New runs go to the Sage root; old Sage runs remain read-only in History.

## Verification sequence

After each source or contract deletion: frontend build, .NET build, Sage worker and notebook tests. At the final source revision: fresh live L3, two independent L4 suites, rational L5 notebook handoff, cold notebook verifier, restart/History check, and a clean-clone build. No prior qualification is assumed current after source changes.

## S1 boundary outcome

The table and edges above describe the `a131f86` baseline before deletion. The Sage app now has a Sage-only React workspace and native action dispatcher. Gmsh/Python providers, mesh partials, fixtures, broker and release implementations, runtime manifests, copied desktop profiles/scripts, and mesh test files are removed. `BatchLauncher.csproj` packages Sage files only and builds `DevShellSage.exe` with its own icon. New evidence uses the configurable `DevShellSage` local application data root. Former `.scientific/runs` Sage evidence is read without modification; source changes make its current qualification stale with a source reason. The historical `desktop-five` profile ID is retained as a minimal compatibility profile, while new installs select `sage-default`.

The only `MATH3D_*` read in an active Sage path is the documented `MATH3D_WSL_DISTRO` migration fallback, after `DEVSHELL_SAGE_WSL_DISTRO` and saved Setup values. It is not written or forwarded as a new configuration name.
