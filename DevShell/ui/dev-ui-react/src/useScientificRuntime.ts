import { useEffect, useRef, useState } from 'react'

export type ScientificBridge = {
  postMessage: (message: unknown) => void
  addEventListener: (name: 'message', handler: (event: MessageEvent) => void) => void
  removeEventListener: (name: 'message', handler: (event: MessageEvent) => void) => void
}

export interface SageRunResult {
  runId: string
  runtimeId: 'sage-wsl'
  recipeId: string
  operation?: string
  state: string
  result?: unknown
  diagnostics?: { code?: string; message?: string }[]
  qualificationSha256?: string
  qualifications?: { recordId: string; capabilityId: string; level: string; status: string; staleReasons: string[] }[]
  sourceDrift?: { state: string; reasons: string[] }
  outputVerification?: { state: 'current' | 'legacy' | 'invalid'; reasons: string[]; artifactCount?: number; manifestSha256?: string }
  environmentDrift?: { state: string; reasons: string[] }
  notebookEvidence?: { state: string; detail: string }
  sageConsumerEvidence?: { verdict?: string }
  sageReproducibilityEvidence?: { verdict?: string; caseCount?: number; qualificationLevel?: string; recordSha256?: string }
  hashes?: Record<string, string>
  sageRunId?: string
}

export interface ScientificJob {
  jobId: string
  profileId: string
  runtimeId: 'sage-wsl'
  recipeId: string
  state: string
  stage?: string
  startedAtUtc?: string
  durationMs: number
  log: string
  error?: string
  outputDirectory: string
  result?: SageRunResult
}

export interface ScientificHistoryEntry {
  jobId: string
  runtimeId: string
  recipeId: string
  state: string
  durationMs: number
  finishedAtUtc: string
  artifactCount: number
}

export interface ScientificQualificationSummary {
  runtimeId: string
  capabilities: { capabilityId: string; highestLevel: string; supportingRuns: { runId: string; recordId: string; recipeId: string; finishedAtUtc: string }[] }[]
  excludedFailedRuns: number
  excludedStaleRecords: number
  excludedUnknownRecords: number
}

export interface SageSetupValues {
  wslDistro: string
  sageExecutable: string
  jupyterPython: string
  evidenceRoot: string
}

export interface SageSetupCheck { component: string; state: string; detail: string }
export interface SageOutputPage { runId: string; artifactId: string; operation: string; columns: string[]; rows: string[][];
  page: number; pageSize: number; pageCount: number; rowCount: number; savedRowCount: number;
  filter: string; sortColumn: number | null; descending: boolean; manifestSha256: string; artifactSha256: string }
export interface SageOutputExport { runId: string; path: string; provenancePath: string; bytes: number; rowCount: number; sha256: string; format: string }

export function useScientificRuntime(bridge: ScientificBridge | null, profileId: string | null, _refreshReport: () => void) {
  const [jobs, setJobs] = useState<Record<string, ScientificJob>>({})
  const [history, setHistory] = useState<ScientificHistoryEntry[] | null>(null)
  const [historyResults, setHistoryResults] = useState<Record<string, SageRunResult>>({})
  const [outputPages, setOutputPages] = useState<Record<string, SageOutputPage>>({})
  const [outputExports, setOutputExports] = useState<Record<string, SageOutputExport>>({})
  const [qualificationSummaries, setQualificationSummaries] = useState<Record<string, ScientificQualificationSummary>>({})
  const [setup, setSetup] = useState<SageSetupValues | null>(null)
  const [setupChecks, setSetupChecks] = useState<Record<string, SageSetupCheck>>({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const requests = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const mergeJob = (job: ScientificJob) => {
    if (job?.profileId !== profileId || job.runtimeId !== 'sage-wsl') return
    setJobs(previous => {
      const current = previous[job.runtimeId]
      if (current?.jobId === job.jobId && current.state !== 'running' && job.state === 'running') return previous
      return { ...previous, [job.runtimeId]: job }
    })
  }

  const send = (runtimeId: string, action: string, extra: Record<string, unknown> = {}) => {
    if (!bridge || !profileId) { setError('Select a Sage workspace profile in the desktop app.'); return }
    if (action === 'history-output-export' && typeof extra.jobId === 'string')
      setOutputExports(previous => { const next = { ...previous }; delete next[extra.jobId as string]; return next })
    const requestId = crypto.randomUUID()
    setError(''); setPending(true)
    const timeout = setTimeout(() => {
      requests.current.delete(requestId)
      setPending(requests.current.size > 0)
      setError(`${action} response timed out. Check job status before retrying.`)
    }, ['qualification-summary', 'history-result'].includes(action) ? 180000 : 60000)
    requests.current.set(requestId, timeout)
    bridge.postMessage({ type: 'scientific.runtime', profileId, runtimeId, requestId, action, ...extra })
  }

  useEffect(() => {
    setJobs({}); setHistory(null); setHistoryResults({}); setOutputPages({}); setOutputExports({}); setQualificationSummaries({}); setSetup(null); setSetupChecks({}); setError(''); setPending(false)
    if (!bridge || !profileId) return
    const receive = (event: MessageEvent) => {
      let message: { type?: string; profileId?: string; requestId?: string; action?: string; error?: string; job?: ScientificJob; data?: unknown }
      try { message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data } catch { return }
      if (message.type === 'scientific.runtime.job') { if (message.job) mergeJob(message.job); return }
      if (message.type !== 'scientific.runtime.result' || message.profileId !== profileId || !message.requestId) return
      const timeout = requests.current.get(message.requestId)
      if (!timeout) return
      clearTimeout(timeout); requests.current.delete(message.requestId); setPending(requests.current.size > 0)
      if (message.error) { setError(message.error); return }
      if (message.action === 'status' && Array.isArray(message.data)) message.data.forEach(item => mergeJob(item as ScientificJob))
      else if (message.action === 'history' && Array.isArray(message.data)) { setHistory(message.data as ScientificHistoryEntry[]); setHistoryResults({}); setQualificationSummaries({}) }
      else if (message.action === 'history-result' && message.data) { const result = message.data as SageRunResult; setHistoryResults(previous => ({ ...previous, [result.runId]: result })) }
      else if (message.action === 'history-output-page' && message.data) { const page = message.data as SageOutputPage; setOutputPages(previous => ({ ...previous, [`${page.runId}:${page.artifactId}`]: page })) }
      else if (message.action === 'history-output-export' && message.data) { const exported = message.data as SageOutputExport; setOutputExports(previous => ({ ...previous, [exported.runId]: exported })) }
      else if (message.action === 'qualification-summary' && message.data) { const summary = message.data as ScientificQualificationSummary; setQualificationSummaries(previous => ({ ...previous, [summary.runtimeId]: summary })) }
      else if ((message.action === 'sage-setup-status' || message.action === 'sage-setup-save') && message.data)
        { setSetup(message.data as SageSetupValues); if (message.action === 'sage-setup-save') setSetupChecks({}) }
      else if (message.action === 'sage-setup-check' && message.data)
        { const check = message.data as SageSetupCheck; setSetupChecks(previous => ({ ...previous, [check.component]: check })) }
      else if (message.action === 'sage-recipe' && message.data) mergeJob(message.data as ScientificJob)
    }
    bridge.addEventListener('message', receive)
    send('', 'status')
    return () => { bridge.removeEventListener('message', receive); requests.current.forEach(clearTimeout); requests.current.clear() }
    // The bridge subscription changes only with the selected workspace profile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge, profileId])

  return { jobs, history, historyResults, outputPages, outputExports, qualificationSummaries, setup, setupChecks, pending, error, send,
    busy: Object.values(jobs).some(job => job.state === 'running') }
}
