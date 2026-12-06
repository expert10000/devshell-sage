# Next Sage stage: prompt, larger outputs, and plots

The next stage should start after S1/S2 source and evidence qualification. It should keep the exact v1 operation package unchanged and add separately versioned contracts for presentation and larger artifacts.

## S3 proposal

1. **Typed Sage prompt.** Provide a form or constrained prompt that resolves to one of the four version 1 operations and displays the typed JSON before execution. Never pass free text to Sage, Python, a notebook cell, or a shell. Unsupported requests receive a clear rejection. This is a convenience layer over the existing contract, not a fifth mathematical operation.
2. **Larger saved outputs.** Introduce a versioned result artifact manifest with explicit byte, row, and count limits. Stream bounded previews in the desktop and retain the full immutable artifact with a hash. History reopens and verifies the saved artifact before showing it. Keep current exact results small until this contract is qualified.
3. **2D visualization.** Start with a concrete consumer such as the polynomial factorization already pinned in Sage/Jupyter. Define a finite rational sample grid, domain, and render limits. Save sample coordinates and a portable SVG or Canvas description with hashes; verify that samples correspond to the saved polynomial. Qualification belongs to this consumer only.
4. **3D visualization.** Choose a specific Sage result and geometry fixture first. A surface or point cloud needs its own typed generation contract, finite coordinate bounds, vertex/triangle caps, camera defaults, and cold artifact verifier. A generic 3D panel without a mathematical source must not receive Sage qualification.
5. **Optional Math3D integration.** After a standalone 3D fixture is qualified, add an adapter that imports the versioned artifact into Math3D. Keep this adapter in the integration repo so this Sage app continues to build alone.

**Exit:** A fresh clone opens saved 2D and 3D artifacts with independently verified hashes and precise stale reasons. Prompt input cannot execute code. Larger output and visualization evidence are separate from Sage exact L3/L4 and notebook L5 records.
