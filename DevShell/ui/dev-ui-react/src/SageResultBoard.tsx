import { useEffect, useRef, useState, type ReactNode } from 'react'

type Row = string[]
type Table = { columns: string[]; rows: Row[]; caption: string }
type Exact = { numerator: string; denominator: string }
type Sample = { x: string; y: string; approximateX: number; approximateY: number }
type ResultView = 'summary' | 'table' | 'plot' | 'raw'

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const exact = (value: unknown): value is Exact => object(value) && typeof value.numerator === 'string' && typeof value.denominator === 'string'
const print = (value: unknown) => exact(value) ? (value.denominator === '1' ? value.numerator : `${value.numerator}/${value.denominator}`) : String(value ?? '—')

function tableFor(operation: string, value: Record<string, unknown>): Table | null {
  if (operation === 'rational.add' && exact(value.left) && exact(value.right) && exact(value.sum))
    return { columns: ['Term', 'Exact value'], rows: [['Left', print(value.left)], ['Right', print(value.right)], ['Sum', print(value.sum)]], caption: 'Exact rational addition' }
  if (operation === 'polynomial.factor' && Array.isArray(value.factors))
    return { columns: ['Factor', 'Coefficients, constant first', 'Multiplicity'], rows: value.factors.slice(0, 7).map((item, index) => {
      const factor = object(item) ? item : {}
      return [`${index + 1}`, Array.isArray(factor.coefficients) ? factor.coefficients.map(print).join(', ') : '—', String(factor.multiplicity ?? '—')]
    }), caption: 'Exact rational polynomial factors' }
  if (operation === 'matrix.solve' && Array.isArray(value.solution))
    return { columns: ['Variable', 'Exact solution', 'Right-hand side'], rows: value.solution.slice(0, 6).map((item, index) => [`x${index + 1}`, print(item), Array.isArray(value.rhs) ? print(value.rhs[index]) : '—']), caption: 'Unique exact matrix solution' }
  if (operation === 'number-field.quadratic.inspect' && Array.isArray(value.splitting))
    return { columns: ['Prime', 'Ideal factor', 'Exponent', 'Residue degree', 'Norm'], rows: value.splitting.flatMap(item => {
      if (!object(item) || !Array.isArray(item.factors)) return []
      return item.factors.slice(0, 2).map((factor, index) => {
        const part = object(factor) ? factor : {}
        return [String(item.prime ?? '—'), String(index + 1), String(part.exponent ?? '—'), String(part.residueDegree ?? '—'), String(part.norm ?? '—')]
      })
    }).slice(0, 6), caption: 'Pinned Q(√2) splitting data' }
  return null
}

function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left
  let b = right < 0n ? -right : right
  while (b !== 0n) { const next = a % b; a = b; b = next }
  return a || 1n
}

function rational(numerator: bigint, denominator: bigint) {
  if (denominator === 0n) throw new Error('Invalid exact polynomial coefficient.')
  const sign = denominator < 0n ? -1n : 1n
  const divisor = gcd(numerator, denominator)
  return { n: sign * numerator / divisor, d: sign * denominator / divisor }
}

function samplesFor(value: Record<string, unknown>): Sample[] {
  if (!Array.isArray(value.coefficients) || value.coefficients.length < 2 || value.coefficients.length > 7)
    throw new Error('Saved polynomial coefficients are unavailable.')
  const coefficients = value.coefficients.map(item => {
    if (!exact(item) || !/^-?(?:0|[1-9][0-9]{0,17})$/.test(item.numerator) || !/^-?(?:0|[1-9][0-9]{0,17})$/.test(item.denominator))
      throw new Error('Saved polynomial coefficients are invalid.')
    return rational(BigInt(item.numerator), BigInt(item.denominator))
  })
  return Array.from({ length: 33 }, (_, index) => {
    const x = rational(BigInt(index - 16), 4n)
    let y = rational(0n, 1n)
    for (const coefficient of coefficients.slice().reverse())
      y = rational(y.n * x.n * coefficient.d + coefficient.n * y.d * x.d, y.d * x.d * coefficient.d)
    return { x: x.d === 1n ? String(x.n) : `${x.n}/${x.d}`, y: y.d === 1n ? String(y.n) : `${y.n}/${y.d}`,
      approximateX: Number(x.n) / Number(x.d), approximateY: Number(y.n) / Number(y.d) }
  })
}

function saveText(name: string, type: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.href = url; link.download = name; link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function csvCell(value: string) { return `"${value.replace(/"/g, '""')}"` }
function axisLabel(value: number) { return Math.abs(value) >= 1000 ? value.toExponential(1) : String(Number(value.toPrecision(3))) }

export function SageResultBoard({ operation, value, runId, sourceStatus = 'saved', savedTable }: {
  operation: string; value: unknown; runId: string; sourceStatus?: string; savedTable?: ReactNode
}) {
  const [presenting, setPresenting] = useState(false)
  const [page, setPage] = useState(0)
  const [sortColumn, setSortColumn] = useState<number | null>(null)
  const [descending, setDescending] = useState(false)
  const [view, setView] = useState<ResultView>(operation === 'polynomial.factor' ? 'plot' : 'summary')
  const [sampleIndex, setSampleIndex] = useState(16)
  const svg = useRef<SVGSVGElement>(null)
  const data = object(value) ? value : {}
  const table = tableFor(operation, data)
  const answer = operation === 'rational.add' && exact(data.sum) ? print(data.sum)
    : operation === 'matrix.solve' && Array.isArray(data.solution) ? `[${data.solution.map(print).join(', ')}]`
    : operation === 'polynomial.factor' && Array.isArray(data.factors) ? `${data.factors.length} exact factors`
    : operation === 'number-field.quadratic.inspect' ? `discriminant ${String(data.discriminant ?? '—')}` : ''
  const sampleState = (() => {
    if (operation !== 'polynomial.factor') return { samples: [] as Sample[], error: '' }
    try { return { samples: samplesFor(data), error: '' } }
    catch (error) { return { samples: [] as Sample[], error: error instanceof Error ? error.message : 'Plot unavailable.' } }
  })()
  const rows = table ? [...table.rows] : []
  if (sortColumn !== null) rows.sort((a, b) => a[sortColumn].localeCompare(b[sortColumn], undefined, { numeric: true }) * (descending ? -1 : 1))
  const pages = Math.max(1, Math.ceil(rows.length / 12))
  const shown = rows.slice(Math.min(page, pages - 1) * 12, (Math.min(page, pages - 1) + 1) * 12)
  const samples = sampleState.samples
  const views: { id: ResultView; label: string }[] = [
    { id: 'summary', label: 'Summary' },
    ...(table ? [{ id: 'table' as const, label: 'Table' }] : []),
    ...(samples.length ? [{ id: 'plot' as const, label: '2D plot' }] : []),
    { id: 'raw', label: 'Raw data' }
  ]
  const activeView = views.some(item => item.id === view) ? view : 'summary'
  const activeSample = samples[Math.min(sampleIndex, samples.length - 1)]
  const minY = samples.length ? Math.min(...samples.map(item => item.approximateY)) : 0
  const maxY = samples.length ? Math.max(...samples.map(item => item.approximateY)) : 1
  const spread = Math.max(1, maxY - minY)
  const zeroY = 240 - (0 - minY) / spread * 200
  const zeroInRange = minY <= 0 && maxY >= 0
  const point = (item: Sample) => `${40 + (item.approximateX + 4) * 65},${240 - (item.approximateY - minY) / spread * 200}`
  useEffect(() => {
    if (!presenting) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setPresenting(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [presenting])
  return <section className={`sage-result-board${presenting ? ' presenting' : ''}`} aria-label="Sage result board">
    <header className="sage-result-board-header"><div><span className="sage-eyebrow">EXACT RESULT · {sourceStatus}</span><h4>{operation}</h4><small>Run {runId}</small></div><div className="sage-result-actions"><button type="button" onClick={() => setPresenting(!presenting)}>{presenting ? 'Close presentation' : 'Present'}</button>{table && !savedTable && <button type="button" onClick={() => {
      const lines = [['sourceRunId', 'operation', ...table.columns], ...rows.map(row => [runId, operation, ...row])]
      saveText(`sage-${runId.slice(0, 12)}.csv`, 'text/csv;charset=utf-8', lines.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n')
    }}>Export CSV</button>}{activeView === 'plot' && samples.length > 0 && <button type="button" onClick={() => {
      if (svg.current) saveText(`sage-plot-${runId.slice(0, 12)}.svg`, 'image/svg+xml', new XMLSerializer().serializeToString(svg.current))
    }}>Export SVG</button>}</div></header>
    <div className="sage-result-tabs" role="tablist" aria-label="Result views" onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const current = views.findIndex(item => item.id === activeView)
      const next = views[(current + (event.key === 'ArrowRight' ? 1 : -1) + views.length) % views.length]
      setView(next.id)
      document.getElementById(`sage-tab-${runId}-${next.id}`)?.focus()
    }}>{views.map(item => <button key={item.id} id={`sage-tab-${runId}-${item.id}`} type="button" role="tab" aria-selected={activeView === item.id} aria-controls={`sage-panel-${runId}-${item.id}`} tabIndex={activeView === item.id ? 0 : -1} onClick={() => setView(item.id)}>{item.label}</button>)}</div>
    <div id={`sage-panel-${runId}-${activeView}`} className="sage-result-view" role="tabpanel" aria-labelledby={`sage-tab-${runId}-${activeView}`} tabIndex={0}>
      {activeView === 'summary' && <><div className="sage-result-highlight"><span className="sage-eyebrow">ANSWER</span><strong>{answer || 'Exact result saved'}</strong></div><p>{table?.caption ?? 'Typed Sage result'} · {sourceStatus} source · Run <code>{runId}</code>.</p><p>Choose Table or 2D plot to inspect a view of the same saved result. Switching views does not run Sage.</p>{sampleState.error && <p role="status">2D view unavailable: {sampleState.error}</p>}</>}
      {activeView === 'table' && table && (savedTable ?? <div className="sage-result-table"><table><caption>{table.caption}</caption><thead><tr>{table.columns.map((column, index) => <th key={column}><button type="button" onClick={() => { setSortColumn(index); setDescending(sortColumn === index && !descending); setPage(0) }}>{column}{sortColumn === index ? (descending ? ' ↓' : ' ↑') : ''}</button></th>)}</tr></thead><tbody>{shown.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody></table>{pages > 1 && <div className="sage-result-pages"><button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1} of {pages}</span><button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button></div>}</div>)}
      {activeView === 'plot' && samples.length > 0 && <figure className="sage-plot"><svg ref={svg} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Polynomial sampled from exact coefficients" viewBox="0 0 600 280"><rect width="600" height="280" fill="#111c2c"/>{[-4, -2, 0, 2, 4].map(tick => <g key={tick}><path d={`M${40 + (tick + 4) * 65} 40 V240`} stroke={tick === 0 ? '#8296aa' : '#34465c'} fill="none"/><text x={40 + (tick + 4) * 65} y="261" fill="#e6edf5" textAnchor="middle" fontSize="12">{tick}</text></g>)}{[0, .5, 1].map(fraction => <path key={fraction} d={`M40 ${240 - fraction * 200} H560`} stroke="#34465c" fill="none"/>)}{zeroInRange && <path d={`M40 ${zeroY} H560`} stroke="#8296aa" fill="none"/>}<polyline points={samples.map(point).join(' ')} fill="none" stroke="#55d6c2" strokeWidth="3" strokeLinejoin="round"/><circle cx={40 + (activeSample.approximateX + 4) * 65} cy={240 - (activeSample.approximateY - minY) / spread * 200} r="6" fill="#ffd166" stroke="#111c2c" strokeWidth="2"/><text x="580" y="261" fill="#e6edf5" fontSize="12">x</text><text x="8" y="24" fill="#e6edf5" fontSize="12">f(x) ≈</text><text x="35" y="44" textAnchor="end" fill="#e6edf5" fontSize="11">{axisLabel(maxY)}</text><text x="35" y="241" textAnchor="end" fill="#e6edf5" fontSize="11">{axisLabel(minY)}</text></svg><div className="sage-plot-inspector"><label htmlFor={`sage-sample-${runId}`}>Inspect exact sample</label><input id={`sage-sample-${runId}`} type="range" min="0" max={samples.length - 1} value={sampleIndex} onChange={event => setSampleIndex(Number(event.target.value))}/><output htmlFor={`sage-sample-${runId}`}>x = {activeSample.x} · f(x) = {activeSample.y}</output></div><figcaption>2D preview from 33 exact rational samples, x = −4…4. Grid lines and the marked sample help inspect the saved polynomial. This view has no separate plot qualification yet.</figcaption><details><summary>All 33 exact samples</summary><div className="sage-result-table"><table><thead><tr><th>x</th><th>f(x)</th></tr></thead><tbody>{samples.map(item => <tr key={item.x}><td>{item.x}</td><td>{item.y}</td></tr>)}</tbody></table></div></details></figure>}
      {activeView === 'raw' && <pre className="sage-result-raw">{JSON.stringify(value, null, 2)}</pre>}
    </div>
  </section>
}
