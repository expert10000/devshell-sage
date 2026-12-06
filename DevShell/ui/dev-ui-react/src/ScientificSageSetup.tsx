import { useEffect, useState } from 'react'
import type { SageSetupValues, useScientificRuntime } from './useScientificRuntime'

const components = [
  ['wsl', 'WSL distribution'], ['sage', 'Sage executable'],
  ['jupyter', 'Jupyter Python'], ['evidence', 'Evidence root']
] as const

export function ScientificSageSetup({ native }: { native: ReturnType<typeof useScientificRuntime> }) {
  const [draft, setDraft] = useState<SageSetupValues | null>(null)
  useEffect(() => { native.send('sage-wsl', 'sage-setup-status') }, []) // Read settings only; no process starts.
  useEffect(() => { if (native.setup) setDraft(native.setup) }, [native.setup])
  const update = (key: keyof SageSetupValues, value: string) =>
    setDraft(previous => previous ? { ...previous, [key]: value } : previous)
  return <section aria-label="Sage setup" className="scientific-lab-probe">
    <h3>Sage setup</h3>
    <p>Save paths, then check each dependency when you choose. Opening this page does not start WSL, Sage, or Jupyter.</p>
    {!draft ? <p>Loading saved setup…</p> : <>
      <label>WSL distribution <input aria-label="WSL distribution" value={draft.wslDistro} onChange={event => update('wslDistro', event.target.value)} /></label>
      <label>Sage executable in WSL <input aria-label="Sage executable in WSL" value={draft.sageExecutable} onChange={event => update('sageExecutable', event.target.value)} placeholder="Auto discover, or /usr/bin/sage" /></label>
      <label>Jupyter Python on Windows <input aria-label="Jupyter Python on Windows" value={draft.jupyterPython} onChange={event => update('jupyterPython', event.target.value)} placeholder="Absolute path to python.exe" /></label>
      <label>Evidence root <input aria-label="Sage evidence root" value={draft.evidenceRoot} onChange={event => update('evidenceRoot', event.target.value)} /></label>
      <button type="button" disabled={native.pending || native.busy} onClick={() => native.send('sage-wsl', 'sage-setup-save', { settings: draft })}>Save Sage setup</button>
      <div aria-label="Dependency checks">
        {components.map(([id, name]) => <p key={id}><strong>{name}</strong>: {native.setupChecks[id]?.state ?? 'Not checked'}
          {native.setupChecks[id]?.detail && <> — {native.setupChecks[id].detail}</>}{' '}
          <button type="button" disabled={native.pending || native.busy || !native.setup || JSON.stringify(draft) !== JSON.stringify(native.setup)}
            onClick={() => native.send('sage-wsl', 'sage-setup-check', { component: id })}>Check {name}</button></p>)}
      </div>
    </>}
    <p>Former <code>MATH3D_WSL_DISTRO</code> settings are read only as a migration alias. Save a WSL distribution here or use <code>DEVSHELL_SAGE_WSL_DISTRO</code>.</p>
  </section>
}
