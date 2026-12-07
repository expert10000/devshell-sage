import { useRef, useState } from 'react'
import { resolveSagePrompt, sageCommandCatalog, sageOutputShapes, sagePromptExamples } from './SagePrompt'
import type { ResolvedSagePrompt } from './SagePrompt'
import type { SageCommandGroup } from './SageCommandCatalog'

const storageKey = 'devshell.sage.recent-prompts.v1'
const favoritesKey = 'devshell.sage.favorite-commands.v1'
const commands = ['add', 'factor', 'solve', 'field']
const catalogGroups: { id: 'All' | 'Favorites' | SageCommandGroup; label: string }[] = [
  { id: 'All', label: 'All' }, { id: 'Favorites', label: 'Favorites' },
  { id: 'Exact arithmetic', label: 'Arithmetic' }, { id: 'Polynomials', label: 'Polynomials' },
  { id: 'Linear systems', label: 'Matrices' }, { id: 'Quadratic field', label: 'Fields' }
]

function savedPrompts(): string[] {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(values) ? values.filter((item): item is string => typeof item === 'string' && item.length <= 4096).slice(0, 40) : []
  } catch { return [] }
}
function savedFavorites(): string[] {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(favoritesKey) ?? '[]')
    const known = new Set(sageCommandCatalog.map(item => item.command))
    return Array.isArray(values) ? values.filter((item): item is string => typeof item === 'string' && known.has(item)).slice(0, 16) : []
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
  const [catalogGroup, setCatalogGroup] = useState<'All' | 'Favorites' | SageCommandGroup>('All')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const [favorites, setFavorites] = useState(savedFavorites)
  const input = useRef<HTMLTextAreaElement>(null)
  const catalog = useRef<HTMLDetailsElement>(null)
  const candidates = search ? recent.filter(item => item.toLowerCase().includes(text.toLowerCase())) : recent
  const catalogMatches = sageCommandCatalog.filter(item =>
    (catalogGroup === 'All' || (catalogGroup === 'Favorites' ? favorites.includes(item.command) : item.group === catalogGroup))
    && `${item.group} ${item.command} ${item.note} ${item.style ?? ''}`.toLowerCase().includes(catalogSearch.trim().toLowerCase()))
  const loadCommand = (command: string) => { setText(command); setIndex(-1); onError(''); input.current?.focus() }
  const copyCommand = async (command: string) => {
    try { await navigator.clipboard.writeText(command); setCopyStatus(`Copied: ${command}`) }
    catch { loadCommand(command); input.current?.select(); setCopyStatus('Clipboard unavailable. Command selected in the prompt for copying.') }
  }
  const toggleFavorite = (command: string) => {
    if (!favorites.includes(command) && favorites.length >= 16) { setCopyStatus('Favorites are limited to 16 commands.'); return }
    const next = favorites.includes(command) ? favorites.filter(item => item !== command) : [...favorites, command]
    setFavorites(next)
    try { localStorage.setItem(favoritesKey, JSON.stringify(next)) } catch { /* Private sessions can disable storage. */ }
    setCopyStatus(favorites.includes(command) ? 'Removed from favorites.' : 'Saved to favorites.')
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
    <details ref={catalog} className="sage-command-catalog" open={catalogOpen} onToggle={event => setCatalogOpen(event.currentTarget.open)}>
      <summary>Command library · {sageCommandCatalog.length} examples</summary>
      <p>Search bounded exact commands, save favorites, or copy a literal command. MATLAB-like forms use literals only; there is no variable workspace.</p>
      <div className="sage-catalog-controls">
        <label>Find a command <input type="search" value={catalogSearch} onChange={event => setCatalogSearch(event.target.value)} placeholder="Try factor, cubic, backslash, rational…" /></label>
        <div className="sage-catalog-filters" aria-label="Command categories">{catalogGroups.map(group => <button key={group.id} type="button" aria-pressed={catalogGroup === group.id} onClick={() => setCatalogGroup(group.id)}>{group.label}<span>{group.id === 'All' ? sageCommandCatalog.length : group.id === 'Favorites' ? favorites.length : sageCommandCatalog.filter(item => item.group === group.id).length}</span></button>)}</div>
        <div className="sage-catalog-meta"><strong>{catalogMatches.length} commands</strong><span>One command per run · exact v1</span></div>
        <p role="status" aria-live="polite" className="sage-catalog-status">{copyStatus}</p>
      </div>
      <div className="sage-command-catalog-list"><ul>{catalogMatches.map(item => <li key={item.command}>
        <div className="sage-catalog-card-top"><span>{item.group}</span>{item.style && <em>{item.style}</em>}<button type="button" className="sage-catalog-favorite" aria-label={`${favorites.includes(item.command) ? 'Remove favorite' : 'Save favorite'}: ${item.command}`} aria-pressed={favorites.includes(item.command)} onClick={() => toggleFavorite(item.command)}>{favorites.includes(item.command) ? '★' : '☆'}</button></div>
        <code>{item.command}</code><small>{item.note}</small>
        <div className="sage-command-catalog-actions"><button type="button" onClick={() => loadCommand(item.command)}>Use command</button><button type="button" onClick={() => void copyCommand(item.command)}>Copy</button></div>
      </li>)}</ul>{catalogMatches.length === 0 && <p className="sage-catalog-empty">{catalogGroup === 'Favorites' ? 'No matching favorites yet. Save a command with the star.' : 'No matching commands. Try another operation or value.'}</p>}</div>
    </details>
    {help && <p role="note">Commands resolve to rational addition, polynomial factorization, matrix solving, or the pinned quadratic field. Fractions use <code>n/d</code>. Literal forms such as <code>factor(x^2 - 1)</code> and <code>mldivide([2 1;1 1],[5;3])</code> are accepted; variables and scripts are rejected. Paste up to 4096 characters; one command runs at a time. Enter runs; Shift+Enter adds a line; Up/Down recalls commands; Tab completes a command; Ctrl+R searches recent commands. No prompt text is executed as code.</p>}
    {recent.length > 0 && <details open={search || undefined}><summary>{search ? 'Search recent commands' : 'Recent commands'} ({candidates.length})</summary>{search && <p>Type to filter; press Up to recall. Escape closes search.</p>}<ul>{candidates.slice(0, 12).map(item => <li key={item}><button type="button" onClick={() => { setText(item); setIndex(-1); onError('') }}>{item}</button></li>)}</ul><button type="button" onClick={() => { setRecent([]); setIndex(-1); try { localStorage.removeItem(storageKey) } catch { /* Storage may be unavailable. */ } }}>Clear recent</button></details>}
  </section>
}
