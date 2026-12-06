# Sage checks

Run the frontend and desktop builds from a fresh clone:

```powershell
npm ci --prefix DevShell/ui/dev-ui-react
npm run build --prefix DevShell/ui/dev-ui-react
dotnet restore BatchLauncher/BatchLauncher.csproj
dotnet build BatchLauncher/BatchLauncher.csproj -c Release
```

Run contract, notebook, recovery, and broker checks:

```powershell
python -m unittest discover -s tests -p test_scientific_sage_worker.py -v
python -m unittest discover -s tests -p test_scientific_sage_reproduce.py -v
python -m unittest discover -s tests -p test_sage_polynomial_handoff.py -v
python -m unittest discover -s tests -p test_sage_matrix_handoff.py -v
python -m unittest discover -s tests -p test_scientific_sage_broker_contract.py -v
dotnet run --project tests/ScientificNotebookRecoveryChecks/ScientificNotebookRecoveryChecks.csproj -c Release
```

The worker and reproduction suites use WSL/Sage when available and skip live cases otherwise. Broker source verification requires a clean Git checkout. After a source or contract change, rerun managed L3, L4, and each required L5 notebook consumer from the app. In History, inspect current, stale, and unknown reasons and reopen the saved notebooks after restarting the app.
