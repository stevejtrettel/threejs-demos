import '../_shared/equations/study.css'
import '../harmonic-map/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import {
  attribute,
  uniform,
  vec2,
  fract,
  length,
  smoothstep,
  abs,
  min,
  fwidth,
  color,
  mix,
} from 'three-study/tsl'
import { edgeInk } from 'kit/three/mesh-drawing'
import { triangleMesh } from 'kit/mesh-fields'
import { meshView } from '../_shared/studies/mesh-view.ts'
import { diagram, windings, type Pair } from './diagram.ts'
import type { Result } from './worker.ts'
document.title = 'Conformal tori'
document.body.innerHTML = `<main>
<header><a href="../chart-atlas/">← Interactive atlas</a><button id="why">The mathematics</button><a href="../pinkall/">Pinkall tori →</a></header>
<article><h1>Conformal <em>tori</em></h1><div class="tools"><select id="surface" aria-label="Surface"><option>Ring torus</option><option>Clifford torus</option><option selected>Pinkall wave</option><option>Implicit twist</option></select>
<select id="resolution" aria-label="Resolution"><option>16</option><option>32</option><option selected>48</option><option>64</option></select></div></article>
<section><div><h3>Surface <span>Rotate or click a point</span></h3><canvas aria-label="Surface with periodic coordinates"></canvas></div>
<div><h3>Period lattice <span>Drag across a seam</span></h3><canvas aria-label="Planar period lattice"></canvas></div></section>
<div class="tools panel"><label>Winding<select id="winding" aria-label="Winding"><option>1, 0</option><option>0, 1</option><option selected>2, 1</option><option>1, −2</option></select></label>
<label><input id="disks" type="checkbox" checked>Flat circles</label>
<label><input id="tri" type="checkbox">Triangles</label><button id="play">Follow loop</button>
<output id="coords"></output></div>
<div id="guide">Gold follows a straight line on the flat torus. Pink copies mark one surface point.</div>
<div role="status"></div>
<dl></dl>
<dialog><form method="dialog"><button>Close</button></form><h2>From a mesh to ℂ / Λ</h2>
<p>The solver sees only triangles and positions. A tree in the mesh and a disjoint tree in its dual leave two edges on a closed genus-one surface. Each gives an integer edge field whose sum around every triangle vanishes.</p>
<p>Add differences of vertex potentials to minimize cotangent energy without changing the periods. The resulting two discrete harmonic one-forms α and β are closed and have zero weighted divergence up to solver error. Choose their order and sign to give oriented degree one.</p>
<p>Let A, B, C be their two squared norms and their cross term, in the order A = ⟨α,α⟩, B = ⟨α,β⟩, C = ⟨β,β⟩. Minimizing energy per unit target area gives τ = (−B + i√(AC − B²)) / C. Integer changes of basis put τ in the modular domain. The reported excess is √(AC − B²) − 1.</p>
<p>Each face has a continuous lift to the plane. Adjacent lifts differ by lattice translations. The gold line closes after p turns in the first direction and q in the second. Straightness in this plane need not mean geodesic motion on the surface. The coordinate grid is generally skew. Small flat circles show the local conformal scale.</p>
<p>Ring torus uses its analytic aspect ratio. Clifford and Pinkall use the independently integrated horizontal lift. The implicit example grows a mesh on a twisted level set with no reference modulus. Increase resolution to check stability. Zero flips alone cannot certify a smooth conformal map.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const checked = (id: string) => (el(id) as HTMLInputElement).checked
const status = document.querySelector('[role=status]')!
const canvas = document.querySelectorAll('canvas')
let result: Result | undefined,
  at: Pair = [0.21, 0.38],
  route = windings[2]!
const mod = (x: number) => x - Math.floor(x)
const viewer = await meshView(canvas[0]!, ({ face, weights }) => {
  if (!result) return
  const { coords } = result
  move(
    [0, 1].map(j => weights.reduce((a, w, i) => a + w * coords[6 * face + 2 * i + j]!, 0)) as Pair,
  )
})
const draw = diagram(canvas[1]!, move)
const tau = uniform(new T.Vector2()),
  cursor = uniform(new T.Vector2()),
  direction = uniform(new T.Vector2()),
  rows = uniform(8),
  disks = uniform(1),
  wire = uniform(0)
const uv = attribute('periods', 'vec2')
const center = (x: typeof cells) => fract(x.add(0.5)).sub(0.5)
const cells = uv.mul(vec2(8, rows)),
  width = fwidth(cells).max(0.00001)
const dist = abs(center(cells)).div(width)
const grid = smoothstep(0.2, 1, min(dist.x, dist.y)).oneMinus()
const local = fract(cells).sub(0.5).div(vec2(8, rows))
const flat = (x: typeof local) => length(vec2(x.x.add(tau.x.mul(x.y)), x.y.mul(tau.y)))
const radius = flat(local)
const aa = fwidth(radius).max(0.00001)
const disk = smoothstep(aa.mul(-0.5).add(0.033), aa.mul(0.5).add(0.033), radius).oneMinus()
const delta = uv.sub(cursor),
  phase = delta.y.mul(direction.x).sub(delta.x.mul(direction.y))
const loop = smoothstep(
  0.6,
  1.65,
  abs(fract(phase.add(0.5)).sub(0.5)).div(fwidth(phase).max(0.00001)),
).oneMinus()
const dot = flat(center(delta))
const base = mix(color('#17485c'), color('#81f9db'), mix(grid, disk, disks))
const material = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.43 })
const pattern = mix(mix(base, color('#04172a'), wire.mul(edgeInk(1))), color('#ffb33e'), loop)
material.colorNode = mix(pattern, color('#ff2662'), smoothstep(0.018, 0.025, dot).oneMinus())
viewer.mesh.material = material
function move(p: Pair) {
  at = [mod(p[0]), mod(p[1])]
  render()
}
function render() {
  if (!result) return
  route = windings[select('winding').selectedIndex]!
  cursor.value.set(...at)
  direction.value.set(...route)
  disks.value = Number(checked('disks'))
  wire.value = Number(checked('tri'))
  el('coords').textContent = '(u, v) = (' + at.map(x => x.toFixed(3)).join(', ') + ')'
  draw(result.tau, at, route, !!disks.value)
  viewer.render()
}
new ResizeObserver(render).observe(canvas[1]!)
const fmt = ([a, b]: Pair) =>
  (Math.abs(a) < 0.000005 ? 0 : a).toFixed(5) + ' + ' + b.toFixed(5) + 'i'
function show(data: Result) {
  result = data
  const { mesh, coords, reference } = data
  const x = mesh.x.slice(),
    box = new T.Box3()
  const v = new T.Vector3()
  for (let i = 0; i < x.length; i += 3) box.expandByPoint(v.fromArray(x, i))
  const center = box.getCenter(new T.Vector3())
  let r = 0
  for (let i = 0; i < x.length; i += 3) r = Math.max(r, v.fromArray(x, i).distanceTo(center))
  for (let i = 0; i < x.length; i++) x[i] = ((x[i]! - center.getComponent(i % 3)) * 1.3) / r
  viewer.show(triangleMesh({ x, faces: mesh.faces }), { corner: { periods: coords } })
  tau.value.set(...data.tau)
  rows.value = Math.round(8 * data.tau[1])
  const stats = {
    'Recovered τ': fmt(data.tau),
    ...(reference
      ? {
          'Reference τ': fmt(reference),
          'Modulus gap': Math.hypot(
            data.tau[0] - reference[0],
            data.tau[1] - reference[1],
          ).toExponential(2),
        }
      : {}),
    Triangles: (mesh.faces.length / 3).toLocaleString(),
    Flips: data.flips,
    'Energy excess': (data.areaFactor - 1).toExponential(2),
    'Max divergence': data.defect.toExponential(1),
  }
  document.querySelector('dl')!.innerHTML = Object.entries(stats)
    .map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>')
    .join('')
  status.textContent = data.flips ? 'Reversed triangles detected. Check refinement.' : ''
  render()
}
let worker: Worker,
  frame = 0
function stop() {
  cancelAnimationFrame(frame)
  frame = 0
  el('play').textContent = 'Follow loop'
}
el('play').onclick = () => {
  if (frame) {
    stop()
    return
  }
  el('play').textContent = 'Pause'
  let prev = performance.now()
  function tick(now: number) {
    const dt = Math.min(0.1, (now - prev) / 1000) / 10
    prev = now
    move([at[0] + dt * route[0], at[1] + dt * route[1]])
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}
function load() {
  stop()
  worker?.terminate()
  const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  status.textContent = 'Computing harmonic forms…'
  w.onerror = e => (status.textContent = e.message)
  w.onmessage = ({ data }: MessageEvent<Result | string>) => {
    if (w !== worker) return
    if (typeof data === 'string') {
      status.textContent = data
      return
    }
    show(data)
  }
  w.postMessage({ id: select('surface').selectedIndex, n: Number(select('resolution').value) })
}
for (const k of ['surface', 'resolution']) el(k).onchange = load
for (const k of ['winding', 'disks', 'tri']) el(k).onchange = render
el('why').onclick = () => document.querySelector('dialog')!.showModal()
load()
