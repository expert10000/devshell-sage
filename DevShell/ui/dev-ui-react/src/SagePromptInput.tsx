import { useState } from 'react'
import { resolveSagePrompt, sageOutputShapes, sagePromptExamples } from './SagePrompt'
import type { ResolvedSagePrompt } from './SagePrompt'

const storageKey = 'devshell.sage.recent-prompts.v1'
const commands = ['add', 'factor', 'solve', 'field']

function savedPrompts(): string[] {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(values) ? values.filter((item): item is string => typeof item === 'string' && item.length <= 512).slice(0, 40) : []
  } catch { return [] }
}

export function SagePromptInput({ onExecute, busy, onError }: {
  onExecute: (value: ResolvedSagePrompt, command: string) => void; busy: boolean; onError: (message: string) => void
}) {
  const [text, setText] = useState('factor x^2 - 1')
  const [recent, setRecent] = useState(savedPrompts)
  const [index, setIndex] = useState(-1)
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState(false)
  const [help, setHelp] = useState(false)
  const candidates = search ? recent.filter(item => item.toLowerCase().includes(text.toLowerCase())) : recent
  const preview = (() => {
    if (!text.trim() || text.trim().toLowerCase() === 'help' || search) return { request: null, error: '' }
    try { return { request: resolveSagePrompt(text), error: '' } }
    catch (error) { return { request: null, error: error instanceof Error ? error.message : 'Invalid Sage command.' } }
  })()
  const execute = () => {
    if (text.trim().toLowerCase() === 'help') { setHelp(true); onError(''); return }
    if (busy) return
    if (!preview.request) { onError(preview.error || 'empty-prompt: enter a bounded Sage command.'); return }
    try {
      onExecute(preview.request, text.trim())
      onError('')
      const next = [text.trim(), ...recent.filter(item => item !== text.trim())].slice(0, 40)
      setRecent(next)
      try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Private sessions can disable storage. */ }
      setIndex(-1); setSearch(false)
    } catch (error) { onError(error instanceof Error ? error.message : 'Invalid Sage command.') }
  }
  const recall = (direction: number) => {
    const next = Math.min(candidates.length - 1, Math.max(-1, index + direction))
    if (index === -1) setDraft(text)
    setIndex(next); setText(next < 0 ? draft : candidates[next])
  }
  return <section className="sage-prompt" aria-label="Sage prompt">
    <div className="sage-prompt-heading"><div><span className="sage-eyebrow">EXACT MATH · TYPED COMMANDS</span><h4>Sage prompt</h4></div><button type="button" onClick={() => setHelp(!help)} aria-expanded={help}>Help</button></div>
    <p>A bounded polynomial example is ready. Review its typed request, then press Enter to run it in Sage. Nothing runs when this page opens.</p>
    <div className="sage-prompt-line"><span aria-hidden="true">sage&gt;</span><textarea aria-label="Sage command" maxLength={512} rows={5} value={text} placeholder="2+2\nadd 1/3 1/6\nfactor x^2 - 1" spellCheck={false}
      onChange={event => { setText(event.target.value); setIndex(-1); onError('') }}
      onKeyDown={event => {
        if (event.ctrlKey && event.key.toLowerCase() === 'r') { event.preventDefault(); setDraft(text); setText(''); setSearch(!search); setIndex(-1) }
        else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); execute() }
        else if (event.key === 'Escape' && search) { event.preventDefault(); setText(draft); setSearch(false); setIndex(-1) }
        else if (event.key === 'ArrowUp') { event.preventDefault(); recall(1) }
        else if (event.key === 'ArrowDown') { event.preventDefault(); recall(-1) }
        else if (event.key === 'Tab') {
          const matches = commands.filter(command => command.startsWith(text.trim().toLowerCase()))
          if (matches.length === 1) { event.preventDefault(); setText(matches[0] + ' ') }
        }
      }} /></div>
    <div className="sage-prompt-toolbar"><button type="button" className="sage-run-command" disabled={busy || !preview.request} onClick={execute}>Run command <span>Enter</span></button><span>{busy ? 'Managed Sage job running…' : preview.request ? 'Ready to run' : 'Choose a supported command'}</span></div>
    <section className="sage-prompt-preview" aria-label="Live Sage request preview">
      <span className="sage-eyebrow">LIVE REQUEST PREVIEW · V1</span>
      {preview.request ? <><strong>{preview.request.operation}</strong><p>{preview.request.description}</p><p><b>Output:</b> {sageOutputShapes[preview.request.operation]}</p><details><summary>Typed parameters sent to Sage</summary><pre>{JSON.stringify(preview.request.parameters, null, 2)}</pre></details></> : <p>{preview.error || 'Enter one of the examples below. Only registered typed operations can run.'}</p>}
    </section>
    <div className="sage-prompt-examples">{sagePromptExamples.map(example => <button key={example} type="button" onClick={() => { setText(example); setIndex(-1); onError('') }}>{example}</button>)}</div>
    {help && <p role="note">Commands: <code>2+2</code>, <code>add a b</code>, <code>factor c0,c1,...</code>, <code>solve row;row | rhs</code>, <code>field 2</code>. Fractions use <code>n/d</code>. Enter runs; Shift+Enter adds a line; Up/Down recalls commands; Tab completes a command; Ctrl+R searches recent commands. No prompt text is executed as code.</p>}
    {recent.length > 0 && <details open={search || undefined}><summary>{search ? 'Search recent commands' : 'Recent commands'} ({candidates.length})</summary>{search && <p>Type to filter; press Up to recall. Escape closes search.</p>}<ul>{candidates.slice(0, 12).map(item => <li key={item}><button type="button" onClick={() => { setText(item); setIndex(-1); onError('') }}>{item}</button></li>)}</ul><button type="button" onClick={() => { setRecent([]); setIndex(-1); try { localStorage.removeItem(storageKey) } catch { /* Storage may be unavailable. */ } }}>Clear recent</button></details>}
  </section>
}
