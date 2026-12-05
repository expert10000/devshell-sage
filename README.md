# DevShell Sage

This repository starts from DevShell Launcher and focuses its opening screen on SageMath in WSL, exact mathematics tests, and the Sage-to-Jupyter handoff. CGAL and VTK are retired as desktop providers: their runtime manifests, installation probes, dedicated workers, fixtures, and tests are removed. Gmsh and Python remain; Gmsh actions that required a separate VTK environment are disabled. Some shared mesh and historical qualification code remains for the later mesh cleanup.

## Build and run on Windows

Requirements: .NET 8 SDK, Node.js, npm, WebView2 Runtime, WSL Ubuntu, and SageMath in WSL for live Sage jobs.

```powershell
npm ci --prefix DevShell/ui/dev-ui-react
npm run build --prefix DevShell/ui/dev-ui-react
dotnet build BatchLauncher/BatchLauncher.csproj -c Release
& .\BatchLauncher\bin\Release\net8.0-windows\BatchLauncher.exe
```

The app opens on **RUNTIMES / Scientific → WSL Ubuntu → SageMath → Tests**. Use **SageMath to Jupyter** in that panel for the notebook handoff. Gmsh and Python remain available under Windows Native during this transition.

Source history: [expert10000/devshell-launcher](https://github.com/expert10000/devshell-launcher). This repository has its own remote and builds independently.
