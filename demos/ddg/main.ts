import '../_shared/equations/study.css'
import './style.css'
import { assemble, sphere, torus, curvature, type Surface } from './mesh.ts'
import { reconstruct } from './fields.ts'
import type { Data } from './worker.ts'
import { triangleMesh, type TriangleMesh } from 'kit/mesh-fields'
import { dot as ball, meshView, nearestVertex } from '../_shared/studies/mesh-view.ts'
const views = [
  'Distance',
  'Heat',
  'Gaussian curvature',
  'Mean curvature',
  'Modes',
  'Reconstruction',
  'Direct fit',
  'Staged fit',
  'Mean curvature flow',
]
document.title = 'Discrete differential geometry'
document.body.innerHTML = `<main>
<header><a href="../spectrum/">← Low modes</a><button id="why">The mathematics</button><a href="../curve-shortening/">Curve shortening →</a></header>
<div class="study"><aside><h1>Discrete <em>geometry</em></h1>
<select aria-label="Study" id="view">${views.map(v => '<option>' + v + '</option>').join('')}</select>
<div class="tools"><select aria-label="Shape" id="shape"><option>Sphere</option><option>Torus</option></select>
<select aria-label="Refinement" id="level"><option>Coarse</option><option>Medium</option><option>Fine</option><option selected>Dense</option><option>Ultra</option></select></div>
<div id="stats"></div>
<label id="tune"><span></span><output></output><input id="amount" type="range" min="0" step="1"></label>
<label hidden id="deform">Normal displacement<input id="amplitude" type="range" min="-0.15" max="0.15" step="0.005" value="0"></label>
<label id="chords"><input id="chord" type="checkbox" checked> Show chord mismatch</label>
<label id="area"><input id="mixed" type="checkbox" checked> Mixed Voronoi area</label>
<label id="mass"><input id="full" type="checkbox"> Consistent mass</label>
<label><input id="edges" type="checkbox"> Triangles</label>
<label><input id="lines" type="checkbox" checked> Contours</label>
<p id="hint"></p>
<div id="scale"></div><div id="range"></div>
<p role="status" id="result"></p></aside>
<canvas aria-label="Triangulated surface"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form><h2>One mesh, several questions</h2>
<p>Use a connected closed triangle mesh. K is the positive cotangent stiffness. The lumped mass gives each vertex a third of each incident triangle’s area. The consistent mass integrates products of linear basis functions. Heat can use either.</p>
<p>Distance uses one implicit heat step for a unit point load, at time c times the mean edge length squared. Normalize the negative face gradients and find a scalar whose gradient best fits that direction field in area-weighted least squares. Fix its value at the source. Compare to great-circle distance on the sphere. Heat uses eight backward Euler steps.</p>
<p>Gaussian curvature divides angle defect by vertex area. Compare mixed Voronoi and barycentric areas. Its integral is 2πχ. Mean curvature shows the magnitude of M⁻¹Kx divided by two. Pointwise values can vary with triangulation even when an integral is exact.</p>
<p>Modes solve Ku = λMu in the mass-orthogonal complement of constants. The displacement slider moves vertices along the original normals for display only. Reconstruction projects the three position fields onto the constant and selected low modes. Partial clusters depend on the choice of basis. Very few modes may collapse the shape.</p>
<p>Fit the lengths induced by scaling the original coordinates by 1.24, 0.96 and 0.79. The optimizer sees only edge lengths and the initial mesh. Damped Gauss–Newton steps use the length Jacobian and its transpose. Staged fit interpolates squared lengths in twelve stages with the same initial damping per stage. Switch off chord mismatch to see the largest incident relative strain. The chord check measures the largest discrepancy to the final target across twelve landmarks. A small edge error can hide folds. Neither approach guarantees injectivity or convergence.</p><p>Mean curvature flow solves (M + Δt K)x⁺ = Mx with mixed areas, rebuilding both operators after each step. Combine one full step and two half steps by extrapolation to reduce time error. Color shows unsigned mean curvature. A round unit sphere has exact radius √(1 − 4t). The run ends before collapse. No remeshing or volume correction.</p>
<p>Dense and Ultra refine the numerical mesh itself. Modes go up to Dense. Fits and flow go up to Fine.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const result = el('result'),
  amount = input('amount')
let s: Surface,
  still: TriangleMesh,
  source = 0,
  data: Data = {},
  worker: Worker | undefined,
  ready = false
let viewer: Awaited<ReturnType<typeof meshView>>
const num = (x: number) => Number(x.toPrecision(4)).toString()
const marker = ball(0.035, 0xffffee)
let request = 0
let timer = 0
const levelSelect = el('level') as HTMLSelectElement
let preferred = levelSelect.selectedIndex
function selectView() {
  const k = index('view')
  const cap = k < 4 ? 4 : k < 6 ? 3 : 2
  for (const option of levelSelect.options) option.disabled = option.index > cap
  const level = Math.min(preferred, cap)
  if (level === levelSelect.selectedIndex) change()
  else {
    levelSelect.selectedIndex = level
    rebuild()
  }
}
function rebuild() {
  const level = index('level') + 2
  s = assemble(index('shape') ? torus(2 ** (level + 1)) : sphere(level))
  still = triangleMesh(s.mesh)
  const x = s.mesh.x
  let best = -Infinity
  for (let i = 0; i < s.n; i++) {
    const d = 3 * x[3 * i]! - 5 * x[3 * i + 1]! + 4 * x[3 * i + 2]!
    if (d > best) {
      best = d
      source = i
    }
  }
  el('stats').textContent = s.n + ' vertices · χ = ' + s.chi + ' · initial area ' + num(s.area)
  change()
}
function change() {
  ready = false
  clearTimeout(timer)
  worker?.terminate()
  worker = undefined
  data = {}
  const k = index('view')
  el('hint').textContent =
    k < 2
      ? 'Click a vertex to move the source. Drag to orbit.'
      : k < 4
        ? 'Drag to orbit. Compare the two topologies.'
        : k === 4
          ? 'The constant mode is excluded.'
          : k === 5
            ? 'Color shows displacement from the original mesh.'
            : 'Color shows the largest relative edge strain at each vertex.'
  el('deform').hidden = k !== 4
  el('mass').hidden = k !== 1
  el('chords').hidden = k !== 6 && k !== 7
  el('area').hidden = k !== 2 && k !== 3
  if (k === 8)
    el('hint').textContent =
      'Scrub time to shrink the surface. Color shows mean curvature magnitude.'
  el('tune').hidden = k === 2 || k === 3
  function tune(name: string, min: number, max: number, start: number) {
    el('tune').querySelector('span')!.textContent = name
    amount.min = String(min)
    amount.max = String(max)
    amount.value = String(start)
  }
  if (k === 0) tune('Time / h²', 1, 6, 2)
  if (k === 1) tune('Time', 0, 60, 24)
  if (k === 4) tune('Mode', 1, 8, 4)
  if (k === 5) tune('Low modes', 3, 8, 6)
  if (k === 6 || k === 7) tune(k === 6 ? 'Accepted step' : 'Metric stage', 0, 18, 0)
  if (k === 8) tune('Time', 0, 24, 12)
  if (k === 2 || k === 3) done()
  else compute()
}
function done() {
  ready = true
  document.querySelector('canvas')!.style.opacity = '1'
  draw()
}
function compute(delay = 0) {
  clearTimeout(timer)
  const id = ++request
  const k = index('view')
  ready = false
  result.textContent = 'Solving…'
  document.querySelector('canvas')!.style.opacity = '.45'
  const w = (worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  w.onerror = e => {
    if (worker === w) result.textContent = e.message
  }
  w.onmessage = (e: MessageEvent<Data & { id: number }>) => {
    if (worker !== w || e.data.id !== request) return
    data = e.data
    if (k >= 4) w.terminate()
    if (data.frames) amount.value = amount.max = String(data.frames.length - 1)
    done()
  }
  timer = window.setTimeout(
    () =>
      w.postMessage({
        level: index('level') + 2,
        shape: index('shape'),
        view: views[k],
        id,
        source,
        amount: +amount.value,
        full: input('full').checked,
      }),
    delay,
  )
}
function draw() {
  if (!ready) return
  const k = index('view'),
    j = +amount.value,
    t = 0.004 * 2 ** (j / 8)
  let x = s.mesh.x,
    u: Float64Array,
    label = '',
    low = 0,
    high = 0
  el('tune').querySelector('output')!.textContent = k === 1 ? num(t) : String(j)
  if (k === 0) {
    const d = data.field!
    u = d.u
    label = 'Solve residual ' + num(d.error)
    if (!index('shape')) {
      let sum = 0
      for (let i = 0; i < s.n; i++) {
        let dot = 0
        for (let a = 0; a < 3; a++) dot += x[3 * i + a]! * x[3 * source + a]!
        sum += (u[i]! - Math.acos(Math.max(-1, Math.min(1, dot)))) ** 2
      }
      label = 'RMS distance error ' + num(Math.sqrt(sum / s.n))
    }
  } else if (k === 1) {
    const heat = data.field!
    u = heat.u
    label = 'Total heat ' + heat.integral!.toFixed(8) + ' · residual ' + num(heat.error)
  } else if (k < 4) {
    const c = curvature(s, input('mixed').checked ? s.mixed : s.mass)
    u = k === 2 ? c.gaussian : c.mean
    label =
      k === 2
        ? '∫ K dA / 2π = ' + num(s.defect.reduce((a, b) => a + b) / (2 * Math.PI))
        : 'Mean curvature magnitude'
  } else if (k === 4) {
    const m = data.modes![j - 1]!
    u = m.u
    label = 'λ = ' + m.lambda.toFixed(6) + ' · residual ' + num(m.error)
  } else if (k === 5) {
    x = reconstruct(s, data.modes!, j)
    u = s.mass.map((_, i) =>
      Math.hypot(...[0, 1, 2].map(a => x[3 * i + a]! - s.mesh.x[3 * i + a]!)),
    )
    label = 'Max displacement ' + num(Math.max(...u))
  } else if (k === 8) {
    const f = data.evolution![j]!
    x = f.x
    u = f.mean
    el('tune').querySelector('output')!.textContent = num(f.time)
    label = 'Area ' + num(f.area) + ' · residual ' + num(f.error)
    if (!index('shape')) {
      const radius = Math.sqrt(1 - 4 * f.time)
      const errors = u.map((_, i) =>
        Math.abs(Math.hypot(x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!) - radius),
      )
      label = 'Area ' + num(f.area) + ' · max radius error ' + num(Math.max(...errors))
    }
  } else {
    const f = data.frames![j]!
    x = f.x
    u = input('chord').checked ? f.chord : f.strain
    el('hint').textContent = input('chord').checked
      ? 'Color shows distances to twelve landmarks compared with the final target.'
      : 'Color shows the largest relative edge strain at each vertex.'
    label =
      'Relative edge error ' +
      num(f.error) +
      ' · chord error to final shape ' +
      num(Math.max(...f.chord))
  }
  low = Math.min(...u)
  high = Math.max(...u)
  if (k === 4 || (k === 2 && low < 0)) {
    high = Math.max(-low, high)
    low = -high
  }
  if ((k === 2 || k === 3 || k === 8) && !index('shape')) {
    const exact = k === 8 ? 1 / Math.sqrt(1 - 4 * data.evolution![j]!.time) : 1
    if (k !== 8) label += ' · max error ' + num(Math.max(high - exact, exact - low))
    // Avoid expanding near-constant fields into a full rainbow.
    low = 0
    high = Math.max(high, 2)
  }
  if (k === 8 && index('shape')) {
    low = 0
    high = Math.max(high, 3)
  }
  if (k === 6 || k === 7) {
    low = 0
    high = Math.max(0.001, high)
  }
  el('range').textContent = num(low) + '   →   ' + num(high)
  result.textContent = label
  viewer.show(x === s.mesh.x ? still : triangleMesh({ x, faces: s.mesh.faces }), {
    vertex: { scalar: u.map(a => (high - low < 1e-10 ? 0.5 : (a - low) / (high - low))) },
  })
  marker.visible = k < 2
  marker.position.fromArray(x, 3 * source)
  style()
}
function style() {
  if (ready)
    viewer.style({
      edges: input('edges').checked,
      contours: input('lines').checked,
      displacement: index('view') === 4 ? +input('amplitude').value : 0,
    })
}
el('why').onclick = () => document.querySelector('dialog')!.showModal()
el('shape').onchange = rebuild
levelSelect.onchange = () => {
  preferred = levelSelect.selectedIndex
  rebuild()
}
el('view').onchange = selectView
for (const id of ['edges', 'lines', 'amplitude']) el(id).oninput = style
for (const id of ['mixed', 'chord']) el(id).oninput = draw
el('full').oninput = () => compute()
amount.oninput = () => (index('view') < 2 ? compute(65) : draw())
meshView(document.querySelector('canvas')!, p => {
  if (ready && index('view') < 2) {
    source = nearestVertex(p)
    compute()
  }
})
  .then(fn => {
    viewer = fn
    viewer.world.add(marker)
    rebuild()
  })
  .catch(e => (result.textContent = String(e)))
