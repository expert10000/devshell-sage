import { useState } from 'react'
import { resolveSagePrompt, sagePromptExamples } from './SagePrompt'
import type { ResolvedSagePrompt } from './SagePrompt'

const storageKey = 'devshell.sage.recent-prompts.v1'
const commands = ['add', 'factor', 'solve', 'field']

function savedPrompts(): string[] {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(values) ? values.filter((item): item is string => typeof item === 'string' && item.length <= 512).slice(0, 40) : []
  } catch { return [] }
}

export function SagePromptInput({ onResolve, onError }: {
  onResolve: (value: ResolvedSagePrompt) => void; onError: (message: string) => void
}) {
  const [text, setText] = useState('')
  const [recent, setRecent] = useState(savedPrompts)
  const [index, setIndex] = useState(-1)
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState(false)
  const [help, setHelp] = useState(false)
  const candidates = search ? recent.filter(item => item.toLowerCase().includes(text.toLowerCase())) : recent
  const resolve = (value = text) => {
    if (value.trim().toLowerCase() === 'help') { setHelp(true); onError(''); return }
    try {
      const request = resolveSagePrompt(value)
      onResolve(request)
      onError('')
      const next = [value.trim(), ...recent.filter(item => item !== value.trim())].slice(0, 40)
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
    <div className="sage-prompt-heading"><div><span className="sage-eyebrow">GUIDED COMMANDS</span><h4>Sage prompt</h4></div><button type="button" onClick={() => setHelp(!help)} aria-expanded={help}>Help</button></div>
    <p>Compose a bounded exact request. Enter previews it; Run below starts the managed Sage job.</p>
    <div className="sage-prompt-line"><span aria-hidden="true">sage&gt;</span><input aria-label="Sage command" maxLength={512} value={text} placeholder="add 1/3 1/6" spellCheck={false}
      onChange={event => { setText(event.target.value); setIndex(-1); onError('') }}
      onKeyDown={event => {
        if (event.ctrlKey && event.key.toLowerCase() === 'r') { event.preventDefault(); setDraft(text); setText(''); setSearch(!search); setIndex(-1) }
        else if (event.key === 'Enter') { event.preventDefault(); resolve() }
        else if (event.key === 'Escape' && search) { event.preventDefault(); setText(draft); setSearch(false); setIndex(-1) }
        else if (event.key === 'ArrowUp') { event.preventDefault(); recall(1) }
        else if (event.key === 'ArrowDown') { event.preventDefault(); recall(-1) }
        else if (event.key === 'Tab') {
          const matches = commands.filter(command => command.startsWith(text.trim().toLowerCase()))
          if (matches.length === 1) { event.preventDefault(); setText(matches[0] + ' ') }
        }
      }} /><button type="button" onClick={() => resolve()}>Preview request</button></div>
    <div className="sage-prompt-examples">{sagePromptExamples.map(example => <button key={example} type="button" onClick={() => { setText(example); resolve(example) }}>{example}</button>)}</div>
    {help && <p role="note">Commands: <code>add a b</code>, <code>factor c0,c1,...</code>, <code>solve row;row | rhs</code>, <code>field 2</code>. Fractions use <code>n/d</code>. Up/Down recalls previews, Tab completes a command, Ctrl+R filters recent prompts. Expressions and Python code are never executed.</p>}
    {recent.length > 0 && <details open={search || undefined}><summary>{search ? 'Search recent prompts' : 'Recent prompts'} ({candidates.length})</summary>{search && <p>Type to filter; press Up to recall. Escape closes search.</p>}<ul>{candidates.slice(0, 12).map(item => <li key={item}><button type="button" onClick={() => { setText(item); resolve(item) }}>{item}</button></li>)}</ul><button type="button" onClick={() => { setRecent([]); setIndex(-1); try { localStorage.removeItem(storageKey) } catch { /* Storage may be unavailable. */ } }}>Clear recent</button></details>}
  </section>
}
