# DevShell Sage

The [standalone Sage extension roadmap](docs/standalone-sage-extension-roadmap.md) tracks the Sage-only app, independent packaging, local service contract, and later optional MATH3D adapter.

This repository starts from DevShell Launcher and focuses its opening screen on SageMath in WSL, exact mathematics tests, and the Sage-to-Jupyter handoff. CGAL and VTK are retired as desktop providers: their runtime manifests, installation probes, dedicated workers, fixtures, tests, and native desktop implementations are removed. Gmsh and Python remain; Gmsh actions that required a separate VTK environment are disabled. Shared mesh and historical broker code remains for the later mesh cleanup.

## Build and run on Windows

Requirements: .NET 8 SDK, Node.js, npm, WebView2 Runtime, WSL Ubuntu, and SageMath in WSL for live Sage jobs.

```powershell
npm ci --prefix DevShell/ui/dev-ui-react
npm run build --prefix DevShell/ui/dev-ui-react
dotnet build BatchLauncher/BatchLauncher.csproj -c Release
& .\BatchLauncher\bin\Release\net8.0-windows\BatchLauncher.exe
```

The app opens on **RUNTIMES / Scientific → WSL Ubuntu → SageMath → Tests**. Use **SageMath to Jupyter** in that panel for the notebook handoff. Gmsh and Python remain available under Windows Native during this transition.

**Reproduce 12 exact cases** requires current managed L3 qualifications for all four exact capabilities. It starts two separate Sage qualification processes as one managed job, cold-verifies saved requests, results, source and runtime identities, and writes four managed L4 qualification records linked to those L3 records. The sealed reproducibility file remains labeled candidate L4 and is not an authenticity signature or broker promotion.

A managed **1/3 + 1/6** Sage result can enter the pinned Jupyter notebook as a bounded L5 consumer qualification when its L4 rational qualification is current. The saved notebook is cold-verified again in History; source, notebook, interpreter, or supporting L4 drift makes the L5 record stale or unknown. This does not certify the broker or a release.

Source history: [expert10000/devshell-launcher](https://github.com/expert10000/devshell-launcher). This repository has its own remote and builds independently.
