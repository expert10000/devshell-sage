# DevShell Sage

Standalone Windows desktop app for bounded SageMath exact operations and pinned Jupyter handoffs. The scientific action boundary contains only Sage; project, job, file, and browser support remain available for Sage work. The app builds without a Math3D checkout or CGAL, Gmsh, and VTK toolchains.

## Build and run

Requirements: .NET 8 SDK, Node.js/npm, and the WebView2 Runtime. WSL, SageMath, and a Jupyter Python are needed only for live calculations and notebook execution.

```powershell
npm ci --prefix DevShell/ui/dev-ui-react
npm run build --prefix DevShell/ui/dev-ui-react
dotnet build BatchLauncher/BatchLauncher.csproj -c Release
& .\BatchLauncher\bin\Release\net8.0-windows\DevShellSage.exe
```

The app opens on **SageMath → Tests**. **Setup** stores the WSL distribution, optional Sage executable, Jupyter Python, and evidence root. Each dependency has a separate explicit check. Opening the app starts none of them. **History** cold-verifies saved Sage evidence and shows stale or unknown reasons per qualification.

Four version 1 exact operations are accepted: rational addition, polynomial factorization, matrix solving, and the fixed Q(√2) splitting fixture. The shared [typed contract](contracts/sage_exact_v1/README.md) rejects executable text and bounds all inputs. L3 covers positive and rejection cases for each operation. L4 reproduces all cases in two independent runs. Managed L5 notebook consumers are available separately for rational, polynomial, and matrix results when their matching L4 qualification is current. The quadratic-field notebook consumer is deferred until a concrete use and fixture are defined.

The S3 workbench has a searchable tree of 88 copyable commands in 15 task branches, 16 local favorites, recall, completion, a live typed request preview, and Enter/Run execution. Literal MATLAB-like forms include `factor(x^3 - 6*x^2 + 11*x - 6)`, `mldivide([2 1;1 1],[5;3])`, and `[2 1;1 1]\[5;3]`. They resolve to the existing bounded exact operations; there is no variable workspace or script execution. Pasted terminal prompts and Markdown snippets resolve to one bounded exact request; multi-command blocks are rejected. Exact output appears beside the prompt with a prominent answer and a table; polynomial results also have a bounded 2D preview and exact sample table. Saved results reopen in History. Presentation and CSV/SVG exports are views of the saved result and carry no additional qualification. The [versioned output manifest contract](contracts/sage_output_v1/README.md) is defined; run writing and cold verification are next. A spatial 3D consumer remains planned.

New evidence is saved in `%LOCALAPPDATA%\DevShellSage\evidence` by default, or in the absolute root saved in Setup. Former Sage runs in `.scientific/runs` are opened read-only; `desktop-five` runs also appear under the new `sage-default` profile. Source or contract changes require fresh qualification.

`DEVSHELL_SAGE_WSL_DISTRO` replaces `MATH3D_WSL_DISTRO`. The old variable is read only when the new setting and variable are absent, as a migration alias. Save the distribution in Setup to stop using the alias. `DEVSHELL_SAGE_EXECUTABLE` and `DEVSHELL_SAGE_JUPYTER_PYTHON` are optional initial defaults; Setup values take precedence.

See the [command tree](docs/sage-command-tree.md), [boundary inventory](docs/sage-boundary-inventory.md), [standalone roadmap](docs/standalone-sage-extension-roadmap.md), and [S3 result-view plan](docs/sage-next-visualization.md). Source history: [expert10000/devshell-launcher](https://github.com/expert10000/devshell-launcher).
