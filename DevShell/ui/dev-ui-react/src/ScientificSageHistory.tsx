import { useEffect, useRef, useState } from 'react'
import type { useScientificRuntime } from './useScientificRuntime'
import { SageResultBoard } from './SageResultBoard'
import { SageSavedTable } from './SageSavedTable'
import { SageSurfaceBoard } from './SageSurfaceBoard'

type Native = ReturnType<typeof useScientificRuntime>

export function ScientificSageHistory({ native }: { native: Native }) {
  const [selected, setSelected] = useState<string | null>(null)
  const resultRef = useRef<HTMLElement>(null)
  const entries = (native.history ?? []).filter(item => item.runtimeId === 'sage-wsl')
  const summary = native.qualificationSummaries['sage-wsl']
  const result = selected ? native.historyResults[selected] : null

  useEffect(() => {
    if (native.history && !summary && !native.pending) native.send('sage-wsl', 'qualification-summary')
    // The History response is the trigger; status updates do not repeat the read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native.history])
  useEffect(() => { if (selected && result) resultRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [selected, result])

  return <section aria-label="Scientific run history" className="scientific-history">
    <h3>Run history</h3>
    <p>Saved Sage runs are read from local result files. Loading History does not start a recipe.</p>
    <button disabled={native.pending} onClick={() => native.send('', 'history')}>{native.history ? 'Refresh history' : 'Load history'}</button>
    <section aria-label="Current qualification summary">
      <h4>Highest current level by capability / sage-wsl</h4>
      {!native.history ? <p>Load history to assess saved evidence.</p> : !summary ? <p role="status">Loading current qualification levels...</p> : <>
        <p>Only verified, successful runs with current source, environment and contract count. Excluded: {summary.excludedFailedRuns} non-successful runs, {summary.excludedStaleRecords} stale records, {summary.excludedUnknownRecords} unknown records.</p>
        {summary.capabilities.length ? <table><thead><tr><th>Capability</th><th>Highest level</th><th>Supporting runs</th></tr></thead><tbody>{summary.capabilities.map(item => <tr key={item.capabilityId}><td>{item.capabilityId}</td><td>{item.highestLevel}</td><td>{item.supportingRuns.map(run => <button key={run.runId} title={`${run.recipeId} / ${run.runId}`} onClick={() => { setSelected(run.runId); native.send('sage-wsl', 'history-result', { jobId: run.runId }) }}>{run.runId.slice(0, 12)}</button>)}</td></tr>)}</tbody></table> : <p>No current qualifications for this provider.</p>}
      </>}
    </section>
    {native.history && <><p role="status">{entries.length} Sage runs</p><table><thead><tr><th>Finished</th><th>Recipe</th><th>State</th><th>Duration</th><th>Result</th></tr></thead><tbody>{entries.map(entry => <tr key={entry.jobId}><td>{new Date(entry.finishedAtUtc).toLocaleString()}</td><td>{entry.recipeId}</td><td>{entry.state}</td><td>{(entry.durationMs / 1000).toFixed(1)} s</td><td><button onClick={() => { setSelected(entry.jobId); native.send('sage-wsl', 'history-result', { jobId: entry.jobId }) }}>Result</button></td></tr>)}</tbody></table></>}
    {selected && <section ref={resultRef} aria-label="Saved Sage result" className="scientific-history-result"><h4>Saved result / {selected.slice(0, 12)}</h4>{!result ? <p role="status">Loading saved result...</p> : <>
      <p>{result.recipeId} / {result.state}</p>
      {result.outputVerification && <p role="status">Output artifacts: {result.outputVerification.state}{result.outputVerification.artifactCount ? ` / ${result.outputVerification.artifactCount} verified files` : ''}{result.outputVerification.reasons.length ? ` / ${result.outputVerification.reasons.join('; ')}` : ''}</p>}
      {result.recipeId === 'sage.exact.v1' && result.state === 'succeeded' && result.result != null && result.outputVerification?.state !== 'invalid' && <SageResultBoard key={result.runId} operation={result.operation ?? ''} value={result.result} runId={result.runId} sourceStatus={result.outputVerification?.state === 'current' ? 'verified' : 'legacy'} savedTable={result.outputVerification?.state === 'current' ? <SageSavedTable native={native} runId={result.runId} polynomial={result.operation === 'polynomial.factor'} denseGrid={result.operation === 'polynomial.factor' && result.outputVerification.artifactCount === 4} /> : undefined} />}
      {result.recipeId === 'sage.surface.v1' && result.state === 'succeeded' && result.result != null && result.outputVerification?.state === 'current' && <SageSurfaceBoard key={result.runId} value={result.result} runId={result.runId} sourceStatus="verified" />}
      {result.outputVerification?.state === 'invalid' && <p>Saved result views are locked until the artifact mismatch is resolved. The original run record remains available below.</p>}
      {result.qualifications?.length ? <table><thead><tr><th>Capability</th><th>Level</th><th>Status</th><th>Reason</th></tr></thead><tbody>{result.qualifications.map(record => <tr key={record.recordId}><td>{record.capabilityId}</td><td>{record.level}</td><td>{record.status}</td><td>{record.staleReasons?.join('; ') || '—'}</td></tr>)}</tbody></table> : <p>No qualification records in this run.</p>}
      {result.notebookEvidence && <p>Notebook evidence: {result.notebookEvidence.state} / {result.notebookEvidence.detail}</p>}
      {result.sourceDrift && <p>Source: {result.sourceDrift.state}{result.sourceDrift.reasons?.length ? ` / ${result.sourceDrift.reasons.join('; ')}` : ''}</p>}
      {result.environmentDrift && <p>Environment: {result.environmentDrift.state}{result.environmentDrift.reasons?.length ? ` / ${result.environmentDrift.reasons.join('; ')}` : ''}</p>}
      <details><summary>Full saved contract</summary><pre>{JSON.stringify(result, null, 2)}</pre></details>
      <button onClick={() => native.send('sage-wsl', 'history-open-output', { jobId: selected })}>Open run folder</button>
    </>}</section>}
  </section>
}
