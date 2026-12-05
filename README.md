# DevShell Sage

This repository starts from DevShell Launcher and focuses its opening screen on SageMath in WSL, exact mathematics tests, and the Sage-to-Jupyter handoff. The existing scientific runtimes and mesh code remain in the tree for a later removal pass.

## Build and run on Windows

Requirements: .NET 8 SDK, Node.js, npm, WebView2 Runtime, WSL Ubuntu, and SageMath in WSL for live Sage jobs.

```powershell
npm ci --prefix DevShell/ui/dev-ui-react
npm run build --prefix DevShell/ui/dev-ui-react
dotnet build BatchLauncher/BatchLauncher.csproj -c Release
& .\BatchLauncher\bin\Release\net8.0-windows\BatchLauncher.exe
```

The app opens on **RUNTIMES / Scientific → WSL Ubuntu → SageMath → Tests**. Use **SageMath to Jupyter** in that panel for the notebook handoff. Other DevShell tabs and runtime providers remain available during this transition.

Source history: [expert10000/devshell-launcher](https://github.com/expert10000/devshell-launcher). This repository has its own remote and builds independently.
