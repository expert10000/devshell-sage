import { useEffect, useState } from 'react'
import type { useScientificRuntime } from './useScientificRuntime'

type Native = ReturnType<typeof useScientificRuntime>
type ViewId = 'result-table' | 'polynomial-samples' | 'polynomial-grid'

export function SageSavedTable({ native, runId, polynomial, denseGrid }: { native: Native; runId: string; polynomial: boolean; denseGrid: boolean }) {
  const [artifactId, setArtifactId] = useState<ViewId>('result-table')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(12)
  const [filterInput, setFilterInput] = useState('')
  const [filter, setFilter] = useState('')
  const [sortColumn, setSortColumn] = useState<number | null>(null)
  const [descending, setDescending] = useState(false)
  const [exportMessage, setExportMessage] = useState('')
  const [jumpInput, setJumpInput] = useState('1')
  const data = native.outputPages[`${runId}:${artifactId}`]
  const current = data && data.page === page && data.pageSize === pageSize && data.filter === filter
    && data.sortColumn === sortColumn && data.descending === descending ? data : null
  const exported = native.outputExports[runId]

  const request = (next: { artifactId?: ViewId; page?: number; pageSize?: number; filter?: string;
    sortColumn?: number | null; descending?: boolean } = {}) => {
    native.send('sage-wsl', 'history-output-page', {
      jobId: runId, artifactId: next.artifactId ?? artifactId, page: next.page ?? page,
      pageSize: next.pageSize ?? pageSize, filter: next.filter ?? filter,
      sortColumn: next.sortColumn === undefined ? sortColumn : next.sortColumn,
      descending: next.descending ?? descending
    })
  }
  useEffect(() => {
    native.send('sage-wsl', 'history-output-page', { jobId: runId, artifactId: 'result-table', page: 0, pageSize: 12 })
    // Load once per saved run; subsequent reads follow explicit controls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId])
  const chooseView = (view: ViewId) => { setArtifactId(view); setPage(0); setSortColumn(null); setDescending(false); request({ artifactId: view, page: 0, sortColumn: null, descending: false }) }
  const exportRows = (format: 'csv' | 'tsv') => {
    setExportMessage(`Writing verified ${format.toUpperCase()}…`)
    native.send('sage-wsl', 'history-output-export', { jobId: runId, artifactId, format, filter, sortColumn, descending })
  }
  return <section className="sage-saved-table" aria-label="Verified saved table">
    <div className="sage-saved-table-toolbar">
      <label>Saved view <select value={artifactId} onChange={event => chooseView(event.target.value as ViewId)}>
        <option value="result-table">Result table</option>{polynomial && <option value="polynomial-samples">2D exact samples (33 rows)</option>}
        {denseGrid && <option value="polynomial-grid">Dense exact grid (1,025 rows)</option>}
      </select></label>
      <form onSubmit={event => { event.preventDefault(); setFilter(filterInput); setPage(0); request({ filter: filterInput, page: 0 }) }}>
        <label htmlFor={`sage-table-filter-${runId}`}>Find in saved cells</label>
        <input id={`sage-table-filter-${runId}`} type="search" value={filterInput} maxLength={128} onChange={event => setFilterInput(event.target.value)} />
        <button type="submit">Apply</button>
      </form>
      <label>Rows per page <select value={pageSize} onChange={event => { const size = Number(event.target.value); setPageSize(size); setPage(0); request({ pageSize: size, page: 0 }) }}>
        {[12, 25, 50, 100].map(size => <option key={size}>{size}</option>)}
      </select></label>
    </div>
    {current ? <div className="sage-result-table"><table><caption>{artifactId === 'result-table' ? 'Verified exact result' : artifactId === 'polynomial-grid' ? 'Verified dense polynomial grid' : 'Verified polynomial samples'} · {current.rowCount} matching rows</caption>
      <thead><tr><th scope="col" className="sage-table-row-number">#</th>{current.columns.map((column, index) => <th scope="col" key={index}><button type="button" title={`Sort by ${column}`} onClick={() => {
        const down = sortColumn === index && !descending; setSortColumn(index); setDescending(down); setPage(0)
        request({ sortColumn: index, descending: down, page: 0 })
      }}>{column}{sortColumn === index ? (descending ? ' ↓' : ' ↑') : ''}</button></th>)}</tr></thead>
      <tbody>{current.rows.map((row, index) => <tr key={index}><th scope="row" className="sage-table-row-number">{page * pageSize + index + 1}</th>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
    </table>{current.rows.length === 0 && <p>No saved rows match the filter.</p>}</div> : <p role="status">Verifying saved table…</p>}
    <div className="sage-result-pages"><button type="button" disabled={!current || page === 0} onClick={() => { setPage(page - 1); request({ page: page - 1 }) }}>Previous</button>
      <span>{current ? `Page ${page + 1} of ${current.pageCount} · ${current.rowCount} matching / ${current.savedRowCount} saved` : 'Loading page'}</span>
      <button type="button" disabled={!current || page >= current.pageCount - 1} onClick={() => { setPage(page + 1); request({ page: page + 1 }) }}>Next</button>
      <form onSubmit={event => { event.preventDefault(); const target = Number(jumpInput) - 1; if (current && Number.isInteger(target) && target >= 0 && target < current.pageCount) { setPage(target); request({ page: target }) } }}>
        <label htmlFor={`sage-table-page-${runId}`}>Go to page</label> <input id={`sage-table-page-${runId}`} type="number" min="1" max={current?.pageCount ?? 1} value={jumpInput} onChange={event => setJumpInput(event.target.value)} /> <button type="submit" disabled={!current}>Go</button>
      </form></div>
    <div className="sage-saved-table-export"><button type="button" disabled={!current} onClick={() => exportRows('csv')}>Export exact CSV</button>
      <button type="button" disabled={!current} onClick={() => exportRows('tsv')}>Export exact TSV</button>
      <small>Exports contain all matching saved rows in the selected order. A provenance sidecar records the source hashes.</small></div>
    {exportMessage && <p role="status">{exported ? <>{exported.format.toUpperCase()} saved: <code>{exported.path}</code> · {exported.rowCount} rows · provenance <code>{exported.provenancePath}</code></> : native.error || exportMessage}</p>}
    <small>Source run {runId} · manifest {current?.manifestSha256.slice(0, 16) ?? 'verifying'}… · artifact {current?.artifactSha256.slice(0, 16) ?? 'verifying'}…</small>
  </section>
}
