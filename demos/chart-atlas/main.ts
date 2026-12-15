import '../_shared/equations/study.css'
import '../harmonic-map/style.css'
import './style.css'
import { plane } from './plane.ts'
import { surface } from './surface.ts'
import { point } from '../ddg/mesh.ts'
import {
  metric,
  speed,
  derivative,
  locate,
  position,
  split,
  type XY,
  type Anchor,
  type Segment,
} from './transition.ts'
import type { Base, Pair, Settings } from './worker.ts'

document.title = 'Interactive atlas'
document.body.innerHTML = `<main>
<header><a href="../surface-charts/">← Surface charts</a><button id="why">The mathematics</button><a href="../torus-lattice/">Conformal tori →</a></header>
<article><h1>Interactive <em>atlas</em></h1><div class="tools">
<select aria-label="Surface" id="surface"><option>Clebsch cubic</option><option>Gyroid garden</option></select>
<select aria-label="Flattening" id="method"><option>Free boundary</option><option>Harmonic disks</option></select>
<label>Radius <output></output><input id="radius" type="range" min=".20" max=".67" step=".01" value=".44"></label></div></article>
<section>
<div><h3>Chart A <span id="a"></span></h3><canvas aria-label="Draw in chart A"></canvas></div>
<div><h3>Surface <span>Drag to rotate</span></h3><canvas aria-label="Surface and lifted curves"></canvas></div>
<div><h3>Chart B <span id="b"></span></h3><canvas aria-label="Draw in chart B"></canvas></div>
</section>
<div class="tools panel"><div class="tools"><button id="undo">Undo</button><button id="clear">Clear</button><button id="example">Example curve</button></div>
<label><input id="grid" type="checkbox" checked>Transition grids</label><label><input id="wire" type="checkbox">Triangles</label>
<label><input id="whole" type="checkbox">Full surface</label>
<select id="move" aria-label="Surface click"><option>Click to move A</option><option>Click to move B</option></select><button id="reset">Reset</button></div>
<div id="guide">Draw in either chart. Gold marks the overlap. White lines show the other chart’s grid.</div>
<div role="status"></div>
<div class="readout"><div><small>Overlap</small><strong id="overlap">—</strong></div><div><small>Chart A · (u, v)</small><strong id="ua">—</strong></div><div><small>Chart B · (s, t)</small><strong id="ub">—</strong></div><div><small>Jacobian · A → B</small><strong id="jac">—</strong></div><div><small>Area scale · A → B</small><strong id="det">—</strong></div></div>
<details><summary>Tangent vector and metric</summary>
<p>Compare the same tangent vector in two bases. The horizontal unit step in A becomes the first column of the Jacobian in B. Both metrics measure its length on the original surface triangle.</p>
<div class="readout"><div><small>Vector in A</small><strong>(1, 0)</strong></div><div><small>Vector in B</small><strong id="vec">—</strong></div><div><small>Metric in A</small><strong id="ga">—</strong></div><div><small>Metric in B</small><strong id="gb">—</strong></div><div><small>Lengths via A and B</small><strong id="speed">—</strong></div></div></details>
<dialog><form method="dialog"><button>Close</button></form><h2>Changing coordinates</h2>
<p>Each chart gives a different pair of coordinates to points on a disk of mesh triangles. Gold is the same set of triangles in both charts. The dark square grid belongs to the current chart. The white curves are the grid of its neighbor, transferred through the overlap.</p>
<p>A point in a triangle is a weighted average of its three corners. Keep those weights and replace the corners by their positions on the surface or in another chart. We split strokes at triangle boundaries before applying this rule. Only portions inside the target chart appear there. The surface view initially shows the union of the two patches. Full surface also reveals old strokes outside the current patches.</p>
<p>Inside a shared triangle, let A and B be the two matrices of edge vectors in the respective charts. The derivative is B A⁻¹. Its columns tell you where the two coordinate directions go. Its determinant measures the local change of area. At an edge the readout uses one incident triangle.</p>
<p>The radius uses shortest paths along mesh edges. Free boundary tries a least-squares conformal map. Harmonic disks prescribe a circular rim. If a map reverses triangles, collapses faces or crosses its rim, we try harmonic and then uniform weights. Each heading shows the actual solve. These checks can miss tangencies. All curves are piecewise linear on the mesh.</p></dialog>
</main>`
const el = (id: string) => document.getElementById(id)!
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const input = (id: string) => el(id) as HTMLInputElement
const status = document.querySelector('[role=status]')!
const canvases = document.querySelectorAll('canvas')
const planes = [plane(canvases[0]!, 0), plane(canvases[2]!, 1)] as const
let base: Base | undefined,
  pair: Pair | undefined,
  centers: [number, number],
  worker: Worker,
  busy = false
let strokes: Segment[][] = [],
  cursor: Anchor | undefined
let shared: number[] = [],
  pendingExample = false
const globe = await surface(canvases[1]!, (i) => {
  if (!base || busy) return
  centers[index('move')] = i
  update()
})
const fmt = (p: XY) => p.map((x) => x.toFixed(3)).join(', ')
function render() {
  if (!pair) return
  for (const p of planes) p.render(strokes, cursor)
  globe.render(strokes, cursor)
  const a = cursor && pair[0].sheet.get(cursor.face),
    b = cursor && pair[1].sheet.get(cursor.face)
  el('ua').textContent = a && cursor ? fmt(position(a, cursor.w)) : '—'
  el('ub').textContent = b && cursor ? fmt(position(b, cursor.w)) : '—'
  if (a && b && base && cursor) {
    const [u, v] = derivative(a, b)
    const matrix = ([r, s]: [XY, XY]) => '[ ' + fmt(r) + ' ]\n[ ' + fmt(s) + ' ]'
    el('jac').textContent = matrix([u, v])
    const { mesh } = base
    const face = cursor.face
    const corners = [0, 1, 2].map((k) => point(mesh.x, mesh.faces[3 * face + k]!))
    const ga = metric(a, corners),
      gb = metric(b, corners),
      vector: XY = [u[0], v[0]]
    el('vec').textContent = fmt(vector)
    el('ga').textContent = matrix(ga)
    el('gb').textContent = matrix(gb)
    el('speed').textContent = speed(ga, [1, 0]).toFixed(6) + '\n' + speed(gb, vector).toFixed(6)
    el('det').textContent = (u[0] * v[1] - u[1] * v[0]).toPrecision(4)
  } else for (const key of ['vec', 'ga', 'gb', 'speed', 'jac', 'det']) el(key).textContent = '—'
}
function background() {
  if (!pair) return
  planes.forEach((p, i) =>
    p.prepare(pair![i]!.sheet, pair![1 - i]!.sheet, input('grid').checked, input('wire').checked),
  )
  render()
}
function show(orient = false) {
  if (!base || !pair) return
  globe.show(base.mesh, pair, input('whole').checked, orient)
  background()
}
function example() {
  if (!pair || !shared.length) return
  const { sheet } = pair[0]
  const mid = shared.map((f) => position(sheet.get(f)!, [1 / 3, 1 / 3]))
  const avg: XY = [0, 0]
  for (const p of mid) {
    avg[0] += p[0] / mid.length
    avg[1] += p[1] / mid.length
  }
  const dist = (p: XY) => Math.hypot(p[0] - avg[0], p[1] - avg[1])
  const center = mid.sort((a, b) => dist(a) - dist(b))[0]!
  // Keep the example centered near the overlap, with room for a full loop.
  center[0] *= 0.46
  center[1] *= 0.46
  const stroke: Segment[] = []
  let last = center
  for (let i = 1; i <= 140; i++) {
    const t = (i / 140) * 2 * Math.PI
    const next: XY = [center[0] + 0.48 * Math.sin(t), center[1] + 0.32 * Math.sin(2 * t)]
    stroke.push(...split(sheet, last, next))
    last = next
  }
  strokes.push(stroke)
  cursor = locate(sheet, center)
  if (!cursor || !pair[1].sheet.has(cursor.face)) cursor = { face: shared[0]!, w: [1 / 3, 1 / 3] }
  render()
}
for (const i of [0, 1] as const) {
  const c = canvases[i * 2]!,
    p = planes[i]
  let last: XY | undefined,
    pen: number | undefined,
    stroke: Segment[] = []
  c.onpointerdown = (e) => {
    if (!pair || busy || pen !== undefined || e.button !== 0) return
    c.setPointerCapture(e.pointerId)
    pen = e.pointerId
    last = p.coords(e)
    stroke = []
    cursor = locate(pair[i].sheet, last)
    render()
  }
  c.onpointermove = (e) => {
    if (!pair || busy || (pen !== undefined && e.pointerId !== pen)) return
    const x = p.coords(e),
      sheet = pair[i].sheet
    if (last) {
      const parts = split(sheet, last, x)
      if (parts.length && !stroke.length) strokes.push(stroke)
      stroke.push(...parts)
      last = x
    }
    cursor = locate(sheet, x)
    render()
  }
  c.onpointerup = (e) => {
    if (e.pointerId === pen && last && pair && !busy) {
      const x = p.coords(e)
      if (Math.hypot(x[0] - last[0], x[1] - last[1]) > 1e-9) c.onpointermove?.(e)
    }
  }
  c.onlostpointercapture = () => {
    last = undefined
    pen = undefined
  }
}
function lock(value: boolean) {
  busy = value
  for (const key of ['method', 'radius', 'reset', 'example', 'move'])
    (el(key) as HTMLButtonElement).disabled = value
}
function update() {
  if (!base) return
  cursor = undefined
  lock(true)
  status.textContent = 'Computing both charts…'
  worker.postMessage({
    centers,
    radius: input('radius').valueAsNumber,
    disk: index('method') === 1,
  } satisfies Settings)
}
function radiusLabel() {
  document.querySelector('output')!.value = input('radius').valueAsNumber.toFixed(2)
}
function reset() {
  if (!base) return
  centers = [...base.centers]
  strokes = []
  pendingExample = true
  input('radius').value = String(base.radius)
  radiusLabel()
  input('whole').checked = false
  input('grid').checked = true
  input('wire').checked = false
  ;(el('method') as HTMLSelectElement).selectedIndex = 0
  ;(el('move') as HTMLSelectElement).selectedIndex = 0
  update()
}
function load() {
  worker?.terminate()
  lock(true)
  base = undefined
  pair = undefined
  cursor = undefined
  strokes = []
  const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  status.textContent = 'Building surface…'
  w.onerror = (e) => {
    status.textContent = e.message
    lock(false)
  }
  w.onmessage = ({ data }: MessageEvent<Base | Pair | string>) => {
    if (worker !== w) return
    if (typeof data === 'string') {
      lock(false)
      status.textContent = data + ' Last drawing retained.'
      return
    }
    if (!Array.isArray(data)) {
      base = data
      reset()
      return
    }
    pair = data
    lock(false)
    shared = [...data[0].sheet.keys()].filter((f) => data[1].sheet.has(f))
    el('overlap').textContent = shared.length + ' faces'
    el('a').textContent = data[0].method
    el('b').textContent = data[1].method
    const fallback = data.some((c) => c.method !== (index('method') ? 'Harmonic' : 'Conformal'))
    status.textContent = !shared.length
      ? 'No shared faces. Move the centers closer or increase the radius.'
      : fallback
        ? 'A chart needed different weights to avoid a fold or crossing. See the chart headings.'
        : ''
    ;(el('example') as HTMLButtonElement).disabled = !shared.length
    show(true)
    if (pendingExample) {
      pendingExample = false
      example()
    }
  }
  w.postMessage({ gyroid: index('surface') === 1 })
}
el('why').onclick = () => document.querySelector('dialog')!.showModal()
el('reset').onclick = reset
el('surface').onchange = load
el('method').onchange = update
el('radius').oninput = radiusLabel
el('radius').onchange = update
el('whole').onchange = () => show()
el('grid').onchange = el('wire').onchange = background
el('clear').onclick = () => {
  strokes = []
  cursor = undefined
  render()
}
el('undo').onclick = () => {
  strokes.pop()
  cursor = undefined
  render()
}
el('example').onclick = example
new ResizeObserver(background).observe(canvases[0]!)
load()
