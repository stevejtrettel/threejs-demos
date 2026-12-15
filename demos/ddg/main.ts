import '../_shared/equations/study.css'
import './style.css'
import { assemble, sphere, torus, curvature, type Surface } from './mesh.ts'
import { diffuse, distance, impulse, reconstruct } from './fields.ts'
import type { Data } from './worker.ts'
import { scene } from './scene.ts'
const views = [
  'Distance',
  'Heat',
  'Gaussian curvature',
  'Mean curvature',
  'Modes',
  'Reconstruction',
  'Direct fit',
  'Staged fit',
]
document.title = 'Discrete differential geometry'
document.body.innerHTML = `<main>
<header><a href="../spectrum/">← Low modes</a><button id="why">The mathematics</button><a href="../atlas/">Surface atlas →</a></header>
<div class="study"><aside><h1>Discrete <em>geometry</em></h1>
<select aria-label="Study" id="view">${views.map((v) => '<option>' + v + '</option>').join('')}</select>
<div class="tools"><select aria-label="Shape" id="shape"><option>Sphere</option><option>Torus</option></select>
<select aria-label="Refinement" id="level"><option>Coarse</option><option selected>Medium</option><option>Fine</option></select></div>
<div id="stats"></div>
<label id="tune"><span></span><output></output><input id="amount" type="range" min="0" step="1"></label>
<label hidden id="deform">Normal displacement<input id="amplitude" type="range" min="-0.15" max="0.15" step="0.005" value="0"></label>
<label id="chords"><input id="chord" type="checkbox" checked> Show chord mismatch</label>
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
<p>Gaussian curvature divides the angle defect by lumped area. Its integral is 2πχ. Mean curvature shows the magnitude of M⁻¹Kx divided by two. Pointwise values can vary with triangulation even when an integral is exact.</p>
<p>Modes solve Ku = λMu in the mass-orthogonal complement of constants. The displacement slider moves vertices along the original normals for display only. Reconstruction projects the three position fields onto the constant and selected low modes. Partial clusters depend on the choice of basis. Very few modes may collapse the shape.</p>
<p>Fit the lengths induced by scaling the original coordinates by 1.24, 0.96 and 0.79. The optimizer sees only edge lengths and the initial mesh. Damped Gauss–Newton steps use the length Jacobian and its transpose. Staged fit interpolates squared lengths in twelve stages with the same initial damping per stage. Switch off chord mismatch to see the largest incident relative strain. The chord check measures the largest discrepancy to the final target across twelve landmarks. A small edge error can hide folds. Neither approach guarantees injectivity or convergence.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const result = el('result'),
  amount = input('amount')
let s: Surface,
  source = 0,
  data: Data = {},
  worker: Worker | undefined,
  ready = false
let viewer: Awaited<ReturnType<typeof scene>>
const num = (x: number) => Number(x.toPrecision(4)).toString()
function rebuild() {
  const level = index('level') + 2
  s = assemble(index('shape') ? torus(2 ** (level + 1)) : sphere(level))
  const x = s.mesh.x
  let best = -Infinity
  for (let i = 0; i < s.n; i++) {
    const d = 3 * x[3 * i]! - 5 * x[3 * i + 1]! + 4 * x[3 * i + 2]!
    if (d > best) {
      best = d
      source = i
    }
  }
  el('stats').textContent = s.n + ' vertices · χ = ' + s.chi + ' · area ' + num(s.area)
  change()
}
function change() {
  ready = false
  worker?.terminate()
  data = {}
  const k = index('view'),
    view = views[k]!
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
  el('chords').hidden = k < 6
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
  const done = () => {
    ready = true
    document.querySelector('canvas')!.style.opacity = '1'
    draw()
  }
  if (k < 4) {
    done()
    return
  }
  result.textContent = 'Solving…'
  document.querySelector('canvas')!.style.opacity = '.25'
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker = w
  w.onerror = (e) => {
    if (worker === w) result.textContent = e.message
  }
  w.onmessage = (e: MessageEvent<Data>) => {
    if (worker !== w) return
    data = e.data
    w.terminate()
    if (data.frames)
      tune(k === 6 ? 'Accepted step' : 'Metric stage', 0, data.frames.length - 1, data.frames.length - 1)
    done()
  }
  w.postMessage({ level: index('level') + 2, shape: index('shape'), view })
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
    const d = distance(s, source, j)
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
    const heat = diffuse(s, impulse(s, source), t, 8, input('full').checked)
    u = heat.u
    label = 'Total heat ' + heat.integral.toFixed(8) + ' · residual ' + num(heat.error)
  } else if (k < 4) {
    const c = curvature(s)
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
    u = s.mass.map((_, i) => Math.hypot(...[0, 1, 2].map((a) => x[3 * i + a]! - s.mesh.x[3 * i + a]!)))
    label = 'Max displacement ' + num(Math.max(...u))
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
  if (k >= 6) {
    low = 0
    high = Math.max(0.001, high)
  }
  el('range').textContent = num(low) + '   →   ' + num(high)
  result.textContent = label
  viewer.show(
    { x, faces: s.mesh.faces },
    u.map((a) => (high - low < 1e-10 ? 0.5 : (a - low) / (high - low))),
    k < 2 ? source : -1,
  )
  style()
}
function style() {
  if (ready)
    viewer.style(
      input('edges').checked,
      input('lines').checked,
      index('view') === 4 ? +input('amplitude').value : 0,
    )
}
el('why').onclick = () => document.querySelector('dialog')!.showModal()
el('shape').onchange = el('level').onchange = rebuild
el('view').onchange = change
for (const id of ['edges', 'lines', 'amplitude']) el(id).oninput = style
for (const id of ['full', 'amount', 'chord']) el(id).oninput = draw
scene(document.querySelector('canvas')!, (i) => {
  if (index('view') < 2) {
    source = i
    draw()
  }
})
  .then((fn) => {
    viewer = fn
    rebuild()
  })
  .catch((e) => (result.textContent = String(e)))
