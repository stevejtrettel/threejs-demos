import '../_shared/equations/study.css'
import '../harmonic-map/style.css'
import './style.css'
import { triangleMesh, type TriangleMesh } from 'kit/mesh-fields'
import { dot, meshView, nearestVertex } from '../_shared/studies/mesh-view.ts'
import { chartPoint } from '../harmonic-map/model.ts'
import { view, grid, wire } from '../harmonic-map/view.ts'
import type { Base, Result, Request } from './worker.ts'
document.title = 'Surface charts'
document.body.innerHTML = `<main><header><a href="../surface-paths/">← Surface paths</a><button id="why">The mathematics</button><a href="../chart-atlas/">Interactive atlas →</a></header>
<article><h1>Surface <em>charts</em></h1><div class="tools">
<select id="shape" aria-label="Surface"><option>Clebsch cubic</option><option>Gyroid garden</option></select>
<select id="method" aria-label="Coordinates"><option>Tangent projection</option><option>Exponential coordinates</option><option>Harmonic disk</option><option selected>Least-squares conformal</option></select></div></article>
<section><div><h3>Surface <span>Click to recenter</span></h3><canvas aria-label="Surface selection"></canvas></div>
<div><h3>Patch <span>Drag to rotate</span></h3><canvas aria-label="Surface patch"></canvas></div>
<div><h3>Chart <span>Click to match</span></h3><canvas aria-label="Planar chart"></canvas></div></section>
<div class="tools panel"><label>Patch radius <output></output><input id="radius" type="range" min=".16" max=".76" step=".01"></label>
<select id="field" aria-label="Display"><option>Coordinate grid</option><option>Angle distortion</option><option>Relative area</option></select>
<label><input type="checkbox" checked id="grid">Grid</label><label><input type="checkbox" id="wire">Triangles</label><button id="reset">Reset</button></div>
<div id="guide"></div><div id="legend"></div><div role="status"></div><dl></dl>
<dialog><form method="dialog"><button>Close</button></form><h2>One patch, four charts</h2>
<p>Click the surface to pick a mesh vertex. The search radius measures shortest paths along mesh edges. Glue complete triangles along connected boundary intervals to keep a disk. Skipped faces indicate where this constraint or connectivity limits the patch.</p>
<p>Tangent projection drops the normal component at the center. It can fold when the surface turns away.</p>
<p>Exponential coordinates invert geodesic flow on the smooth equation. Newton shooting uses Jacobi fields and nearby directions. We reject paths exiting the domain, reaching a conjugate point or exceeding 1.1 times the radius. Faces with failed shots are omitted. Multiple routes can exist. Finding a solution does not establish that it is shortest.</p>
<p>Harmonic coordinates send the rim to a circle by arc length and solve two cotangent Laplace equations. Least-squares conformal coordinates pin two boundary vertices and minimize the area-weighted squared Cauchy–Riemann residuals on the triangles. The remaining boundary is free.</p>
<p>The plane is fitted by translation and uniform scaling. K is the ratio of singular values. We report the area-weighted RMS of log K. Relative area compares each signed Jacobian to the mean. Pink marks local reversals or collapses. Rim crossings count strict intersections of nonadjacent boundary edges for complete maps. Tangencies and global overlaps may still occur. A click on overlapping triangles picks one sheet.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const input = (id: string) => el(id) as HTMLInputElement
const canvases = document.querySelectorAll('canvas')
const status = document.querySelector('[role=status]')!
let worker: Worker,
  base: Base | undefined,
  current: Result | undefined,
  center = 0,
  serial = 0
const locator = await meshView(canvases[0]!, (p) => {
  if (base) {
    center = nearestVertex(p)
    request()
  }
})
const marker = dot(0.035, 0xffffee)
locator.world.add(marker)
let surface: TriangleMesh
const panels = await Promise.all(
  [1, 2].map((i) =>
    view(canvases[i]!, i === 2, (p) => {
      if (!current) return
      for (const panel of panels) panel.mark(p)
      const [u, v] = chartPoint(current, p)
      el('guide').textContent =
        'Matched chart point (' +
        u.toFixed(3) +
        ', ' +
        v.toFixed(3) +
        '). Rotate the patch if hidden.'
    }),
  ),
)
const methods = [
  'The tangent plane can fold where the patch bends away.',
  'The chart shows initial geodesic velocities. Inverse shots may select different branches.',
  'The rim is fixed to a circle. Watch for crowding near the boundary.',
  'Two rim vertices are pinned. The rest of the boundary finds its own shape.',
]
function draw() {
  if (!current) return
  const mode = index('field')
  for (const panel of panels) panel.show(current, mode)
  el('legend').textContent =
    [
      'Click the patch or chart to match points.',
      'Teal K = 1 · amber K ≥ 2',
      'Violet ≤ ½× · teal 1× · amber ≥ 2×',
    ][mode] + ' Pink marks reversed or collapsed triangles.'
}
function show(data: Result) {
  for (const c of [canvases[1]!, canvases[2]!]) c.style.visibility = 'visible'
  current = data
  status.textContent = ''
  const scalar = new Float64Array(base!.mesh.x.length / 3).fill(0.03)
  for (const i of data.vertices) scalar[i] = 0.59
  locator.show(surface, { vertex: { scalar } })
  marker.position.fromArray(base!.mesh.x, 3 * data.center)
  locator.render()
  for (const panel of panels) panel.clear()
  const m = data.metrics
  el('guide').textContent = methods[data.method]!
  const stats = {
    'Patch faces': data.total,
    Skipped: data.skipped,
    Omitted: data.total - m.area.length,
    'Rim crossings': data.crossings ?? '—',
    Flipped: m.flips,
    Collapsed: m.collapsed,
    'RMS log K': m.rms.toFixed(4),
    ...(data.gap !== null
      ? { 'Max shot gap': data.gap.toExponential(1) }
      : data.residual !== null
        ? { 'CG residual': data.residual.toExponential(1) }
        : {}),
  }
  document.querySelector('dl')!.innerHTML = Object.entries(stats)
    .map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>')
    .join('')
  draw()
}
const cache = new Map<number, Result>()
let active: Request | undefined
function request() {
  const radius = input('radius').valueAsNumber,
    method = index('method')
  document.querySelector('output')!.value = radius.toFixed(2)
  if (!base) return
  const key = center * 100 + Math.round(radius * 100)
  if (serial !== key) {
    serial = key
    cache.clear()
  }
  const found = cache.get(method)
  if (found) {
    show(found)
    return
  }
  status.textContent = 'Computing chart…'
  if (active) return
  active = { center, radius, method }
  worker.postMessage(active)
}
function reset() {
  if (!base) return
  center = base.center
  input('radius').value = index('shape') ? '.43' : '.44'
  for (const panel of panels) panel.reset()
  request()
}
function load() {
  worker?.terminate()
  base = undefined
  active = undefined
  current = undefined
  cache.clear()
  status.textContent = 'Building surface…'
  const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  w.onerror = (e) => {
    status.textContent = e.message
    active = undefined
  }
  w.onmessage = ({ data }: MessageEvent<Result | Base | string>) => {
    if (w !== worker) return
    const sent = active
    active = undefined
    if (typeof data === 'string') {
      if (
        sent &&
        (sent.method !== index('method') ||
          sent.center !== center ||
          sent.radius !== input('radius').valueAsNumber)
      ) {
        request()
        return
      }
      current = undefined
      document.querySelector('dl')!.replaceChildren()
      el('guide').textContent = ''
      el('legend').textContent = ''
      for (const c of [canvases[1]!, canvases[2]!]) c.style.visibility = 'hidden'
      status.textContent = data
      return
    }
    if (!('chart' in data)) {
      base = data
      surface = triangleMesh(base.mesh)
      reset()
      return
    }
    if (data.center === center && data.radius === input('radius').valueAsNumber)
      cache.set(data.method, data)
    request()
  }
  w.postMessage({ id: 3 + index('shape') })
}
el('why').onclick = () => document.querySelector('dialog')!.showModal()
el('shape').onchange = load
el('method').onchange = request
el('field').onchange = draw
input('radius').oninput = () =>
  (document.querySelector('output')!.value = input('radius').valueAsNumber.toFixed(2))
input('radius').onchange = request
function style() {
  grid.value = Number(input('grid').checked)
  wire.value = Number(input('wire').checked)
  for (const panel of panels) panel.render()
}
el('wire').onchange = el('grid').onchange = style
el('reset').onclick = () => {
  ;(el('method') as HTMLSelectElement).selectedIndex = 3
  ;(el('field') as HTMLSelectElement).selectedIndex = 0
  input('grid').checked = true
  input('wire').checked = false
  style()
  reset()
}
load()
