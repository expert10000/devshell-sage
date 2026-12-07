import { useRef, useState } from 'react'
import { resolveSagePrompt, sageCommandCatalog, sageOutputShapes, sagePromptExamples } from './SagePrompt'
import type { ResolvedSagePrompt } from './SagePrompt'

const storageKey = 'devshell.sage.recent-prompts.v1'
const commands = ['add', 'factor', 'solve', 'field']

function savedPrompts(): string[] {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(values) ? values.filter((item): item is string => typeof item === 'string' && item.length <= 4096).slice(0, 40) : []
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
  const [catalogOpen, setCatalogOpen] = useState(true)
  const [catalogSearch, setCatalogSearch] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const catalog = useRef<HTMLDetailsElement>(null)
  const candidates = search ? recent.filter(item => item.toLowerCase().includes(text.toLowerCase())) : recent
  const catalogMatches = sageCommandCatalog.filter(item => `${item.group} ${item.command} ${item.note}`.toLowerCase().includes(catalogSearch.toLowerCase()))
  const loadCommand = (command: string) => { setText(command); setIndex(-1); onError(''); input.current?.focus() }
  const copyCommand = async (command: string) => {
    try { await navigator.clipboard.writeText(command); setCopyStatus(`Copied: ${command}`) }
    catch { loadCommand(command); input.current?.select(); setCopyStatus('Clipboard unavailable. Command selected in the prompt for copying.') }
  }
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
    <div className="sage-prompt-heading"><div><span className="sage-eyebrow">EXACT MATH · TYPED COMMANDS</span><h4>Sage prompt</h4></div><div className="sage-prompt-heading-actions"><button type="button" onClick={() => { setCatalogOpen(true); window.requestAnimationFrame(() => catalog.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })) }}>Commands · {sageCommandCatalog.length}</button><button type="button" onClick={() => setHelp(!help)} aria-expanded={help}>Help</button></div></div>
    <p>Paste one command from the library, a code block, or a <code>sage&gt;</code> line. Review the typed request, then press Enter to run it. Nothing runs when this page opens.</p>
    <div className="sage-prompt-line"><span aria-hidden="true">sage&gt;</span><textarea ref={input} aria-label="Sage command" rows={5} value={text} placeholder="2+2\nadd 1/3 1/6\nfactor x^2 - 1" spellCheck={false}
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
      {preview.request ? <><strong>{preview.request.operation}</strong><p>{preview.request.description}</p><p><b>Parsed command:</b> <code>{preview.request.normalizedCommand}</code></p><p><b>Output:</b> {sageOutputShapes[preview.request.operation]}</p><details><summary>Typed parameters sent to Sage</summary><pre>{JSON.stringify(preview.request.parameters, null, 2)}</pre></details></> : <p>{preview.error || 'Choose a command below. Only registered typed operations can run.'}</p>}
    </section>
    <div className="sage-prompt-examples">{sagePromptExamples.map(example => <button key={example} type="button" onClick={() => loadCommand(example)}>{example}</button>)}</div>
    <details ref={catalog} className="sage-command-catalog" open={catalogOpen} onToggle={event => setCatalogOpen(event.currentTarget.open)}><summary>Command library · {sageCommandCatalog.length} copyable examples</summary><p>Four exact operations, with terminal, function, and typed names. Use loads a command into the prompt; Copy puts it on the clipboard. Pasting several commands at once is rejected.</p><label>Find a command <input type="search" value={catalogSearch} onChange={event => setCatalogSearch(event.target.value)} placeholder="Search arithmetic, factor, solve, field…" /></label><div className="sage-command-catalog-list"><ul>{catalogMatches.map(item => <li key={item.command}><div><small>{item.group} · {item.note}</small><code>{item.command}</code></div><div className="sage-command-catalog-actions"><button type="button" onClick={() => loadCommand(item.command)}>Use</button><button type="button" onClick={() => void copyCommand(item.command)}>Copy</button></div></li>)}</ul>{catalogMatches.length === 0 && <p>No matching commands.</p>}</div><p role="status" aria-live="polite">{copyStatus}</p></details>
    {help && <p role="note">Commands resolve to rational addition, polynomial factorization, matrix solving, or the pinned quadratic field. Fractions use <code>n/d</code>. Paste up to 4096 characters; one command runs at a time. Enter runs; Shift+Enter adds a line; Up/Down recalls commands; Tab completes a command; Ctrl+R searches recent commands. No prompt text is executed as code.</p>}
    {recent.length > 0 && <details open={search || undefined}><summary>{search ? 'Search recent commands' : 'Recent commands'} ({candidates.length})</summary>{search && <p>Type to filter; press Up to recall. Escape closes search.</p>}<ul>{candidates.slice(0, 12).map(item => <li key={item}><button type="button" onClick={() => { setText(item); setIndex(-1); onError('') }}>{item}</button></li>)}</ul><button type="button" onClick={() => { setRecent([]); setIndex(-1); try { localStorage.removeItem(storageKey) } catch { /* Storage may be unavailable. */ } }}>Clear recent</button></details>}
  </section>
}
