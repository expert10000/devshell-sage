import { useMemo, useState } from 'react'

type Geometry = { fixture: string; gridSize: number; vertices: string[][]; triangles: number[][]; verified: boolean }
const fraction = (value: string) => {
  if (!/^-?(?:0|[1-9]\d{0,8})(?:\/[1-9]\d{0,8})?$/.test(value)) throw new Error('Invalid exact coordinate.')
  const [numerator, denominator = '1'] = value.split('/')
  return Number(numerator) / Number(denominator)
}
function parse(value: unknown): Geometry {
  if (!value || typeof value !== 'object') throw new Error('Saved surface geometry is missing.')
  const item = value as Geometry
  if (item.fixture !== 'paraboloid' || item.gridSize !== 9 || item.verified !== true
    || !Array.isArray(item.vertices) || item.vertices.length !== 81
    || !Array.isArray(item.triangles) || item.triangles.length !== 128) throw new Error('Surface fixture is invalid.')
  item.vertices.forEach(vertex => {
    if (!Array.isArray(vertex) || vertex.length !== 3 || vertex.some(coordinate => typeof coordinate !== 'string')) throw new Error('Surface vertex is invalid.')
    vertex.forEach(fraction)
  })
  item.triangles.forEach(face => {
    if (!Array.isArray(face) || face.length !== 3 || face.some(index => !Number.isInteger(index) || index < 0 || index >= 81))
      throw new Error('Surface triangle is invalid.')
  })
  return item
}

export function SageSurfaceBoard({ value, runId, sourceStatus = 'saved' }: { value: unknown; runId: string; sourceStatus?: string }) {
  const [azimuth, setAzimuth] = useState(35)
  const [elevation, setElevation] = useState(42)
  const [zoom, setZoom] = useState(82)
  const geometry = useMemo(() => { try { return { value: parse(value), error: '' } } catch (error) {
    return { value: null, error: error instanceof Error ? error.message : 'Geometry unavailable.' }
  } }, [value])
  const faces = useMemo(() => {
    if (!geometry.value) return []
    const theta = azimuth * Math.PI / 180
    const phi = elevation * Math.PI / 180
    const vertices = geometry.value.vertices.map(vertex => {
      const [x, y, z] = vertex.map(fraction)
      const horizontal = x * Math.cos(theta) - y * Math.sin(theta)
      const depth = x * Math.sin(theta) + y * Math.cos(theta)
      return { x: 320 + horizontal * zoom,
        y: 240 + depth * Math.sin(phi) * zoom * .4 - (z - 3) * Math.cos(phi) * zoom * .35, depth, z }
    })
    return geometry.value.triangles.map((triangle, index) => {
      const points = triangle.map(vertex => vertices[vertex])
      const depth = points.reduce((sum, point) => sum + point.depth, 0) / 3
      const height = points.reduce((sum, point) => sum + point.z, 0) / 3
      return { index, depth, height, points: points.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ') }
    }).sort((left, right) => right.depth - left.depth)
  }, [geometry.value, azimuth, elevation, zoom])
  return <section className="sage-result-board sage-surface-board" aria-label="Sage 3D surface board">
    <header className="sage-result-board-header"><div><span className="sage-eyebrow">BOUNDED 3D · {sourceStatus}</span><h4>Paraboloid surface</h4><small>Run {runId}</small></div></header>
    {geometry.error ? <p role="alert">{geometry.error}</p> : <>
      <p>z = x² + y² · x,y ∈ [−2, 2] · step 1/2 · 81 exact vertices · 128 triangles</p>
      <div className="sage-surface-controls">
        <label>Rotate <input type="range" min="0" max="360" value={azimuth} onChange={event => setAzimuth(Number(event.target.value))} /><output>{azimuth}°</output></label>
        <label>Elevation <input type="range" min="15" max="75" value={elevation} onChange={event => setElevation(Number(event.target.value))} /><output>{elevation}°</output></label>
        <label>Zoom <input type="range" min="60" max="110" value={zoom} onChange={event => setZoom(Number(event.target.value))} /><output>{zoom}%</output></label>
        <button type="button" onClick={() => { setAzimuth(35); setElevation(42); setZoom(82) }}>Reset view</button>
      </div>
      <figure className="sage-plot sage-surface-figure"><svg role="img" aria-label="Interactive projection of the saved paraboloid surface" viewBox="0 0 640 440">
        <rect width="640" height="440" fill="#111c2c" />
        {faces.map(face => <polygon key={face.index} points={face.points} fill={`hsl(${174 + face.height * 7} 62% ${34 + face.height * 3}%)`} stroke="#18384a" strokeWidth="1" />)}
        <text x="24" y="32" fill="#e6edf5" fontSize="16">z = x² + y²</text>
        <text x="24" y="413" fill="#b9c9d8" fontSize="12">Rotate, elevate, or zoom this saved geometry. Controls do not run Sage.</text>
      </svg><figcaption>Fixed Sage sample, displayed with a depth sorted projection. This view has its own bounds and cold artifact check; it has no L3, L4, or L5 qualification.</figcaption></figure>
      <details><summary>Exact geometry · 81 vertices, 128 triangles</summary><pre className="sage-result-raw">{JSON.stringify(geometry.value, null, 2)}</pre></details>
    </>}
  </section>
}
