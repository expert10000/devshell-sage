import { useEffect, useState } from 'react'
import { ScientificSageHistory } from './ScientificSageHistory'
import { ScientificSagePanel } from './ScientificSagePanel'
import { ScientificSageSetup } from './ScientificSageSetup'
import { useScientificRuntime } from './useScientificRuntime'
import type { ScientificBridge } from './useScientificRuntime'

type Section = 'Tests' | 'History' | 'Setup'

export function ScientificRuntimesWorkspace({ profileId, bridge }: { profileId: string | null; projects?: unknown[]; bridge: ScientificBridge | null }) {
  const [section, setSection] = useState<Section>('Tests')
  const [clock, setClock] = useState(() => Date.now())
  const native = useScientificRuntime(bridge, profileId, () => {})
  const job = native.jobs['sage-wsl']
  useEffect(() => { setSection('Tests') }, [profileId])
  useEffect(() => {
    if (job?.state !== 'running') return
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [job?.state])
  const elapsed = job ? (job.state === 'running' && job.startedAtUtc ? Math.max(job.durationMs, clock - Date.parse(job.startedAtUtc)) : job.durationMs) : 0

  return <main className="scientific-runtime-workspace" aria-label="SageMath workspace">
    <header className="scientific-runtime-header"><div><span className="scientific-runtime-kicker">DEVSHELL SAGE</span><h1>SageMath &amp; Jupyter</h1><p>Bounded exact mathematics in WSL, reproducible tests, and pinned notebook handoff.</p></div></header>
    {native.error && <p role="alert">{native.error}</p>}
    <section className="scientific-job-bar" aria-label="Scientific job status"><strong>Managed Sage job</strong>{job ? <div className="scientific-job-summary"><span className={`scientific-job-state ${job.state === 'running' ? 'running' : ''}`}>{job.state}</span><span className="scientific-job-name">{job.recipeId}</span><span role="status">{job.stage || job.state}</span><time aria-label="Elapsed time">{Math.floor(elapsed / 60000)}:{String(Math.floor(elapsed / 1000) % 60).padStart(2, '0')}</time><button disabled={job.state !== 'running'} onClick={() => native.send('sage-wsl', 'stop', { jobId: job.jobId })}>Stop</button><button onClick={() => native.send('sage-wsl', 'open-log', { jobId: job.jobId })}>Open log</button></div> : <span>No job in this session. Opening the app does not run Sage or Jupyter.</span>}</section>
    <nav className="scientific-runtime-sections" aria-label="SageMath runtime sections">{(['Tests', 'History', 'Setup'] as const).map(name => <button key={name} className={section === name ? 'selected' : ''} aria-pressed={section === name} onClick={() => setSection(name)}>{name}</button>)}</nav>
    {section === 'Tests' && <ScientificSagePanel native={native} />}
    {section === 'History' && <ScientificSageHistory native={native} />}
    {section === 'Setup' && <ScientificSageSetup native={native} />}
  </main>
}
