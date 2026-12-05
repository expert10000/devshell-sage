import type { RuntimeProfile } from './scientificRuntimeProfiles'
import type { useScientificRuntime } from './useScientificRuntime'

type Props = { runtime: RuntimeProfile; native: ReturnType<typeof useScientificRuntime>; edited: boolean; onArtifacts: () => void }

export function ScientificRecipePanel({ runtime, native, edited }: Props) {
  const available = runtime.kind === 'gmsh' && runtime.execution === 'windows-native' && !edited
  const job = native.jobs[runtime.id]
  return <section className="scientific-recipe-panel" aria-label="Scientific command recipes">
    <h3>Gmsh runtime commands</h3>
    <p>Run a probe and compile/link check before a managed Gmsh worker gate.</p>
    <div className="scientific-inspector-actions">
      {([['version', 'Version'], ['configure', 'Configure'], ['build', 'Build'], ['compile-link', 'Compile & link'], ['run', 'Run'], ['test-all', 'Test all']] as const).map(([id, name]) =>
        <button key={id} disabled={!available || native.busy || native.pending} onClick={() => native.send(runtime.id, 'recipe', { recipeId: id })}>{name}</button>)}
    </div>
    {job && <section className="scientific-recipe-job" aria-label="Scientific job output">
      <h3>{job.recipeId} / {job.state}</h3>
      <p>{job.stage ?? 'run'} / {job.durationMs} ms / <code>{job.outputDirectory}</code></p>
      <div className="scientific-inspector-actions">
        <button disabled={job.state !== 'running' || native.pending} onClick={() => native.send(runtime.id, 'stop', { jobId: job.jobId })}>Stop</button>
        <button onClick={() => native.send(runtime.id, 'open-log', { jobId: job.jobId })}>Open full log</button>
        <button onClick={() => native.send(runtime.id, 'open-output', { jobId: job.jobId })}>Open output folder</button>
      </div>
      <pre>{job.log || 'Waiting for output...'}</pre>
      {job.error && <p role="alert">{job.error}</p>}
    </section>}
  </section>
}
