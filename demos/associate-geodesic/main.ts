import { frameEdits } from 'kit/interactive'
import './style.css'
import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import { initial, study, type Answer, type Inputs } from './model.ts'
import { extent } from '../associate-family/model.ts'
import { drawing, observePositions, type Resolution } from './drawing.ts'

document.title = 'Bending a geodesic · Steve Trettel'
const root = document.createElement('main')
root.innerHTML = `
<header>
  <div><small>DIFFERENTIAL GEOMETRY &nbsp; / &nbsp; ASSOCIATE FAMILY</small>
  <h1>Bending a <i>geodesic</i></h1></div>
  <p id="explain"></p>
</header>
<section>
  <article>
    <h2>In the chart <span>u, v</span></h2>
    <svg viewBox="-240 -122 480 244" role="img" aria-label="Geodesic in the fixed cut chart">
      <defs><pattern id="grid" patternUnits="userSpaceOnUse" width="34" height="32.47">
        <path d="M34 0H0V33" fill="none" stroke="#b7c6bf" stroke-width="1.3"/></pattern></defs>
      <rect x="-204" y="-97.41" width="408" height="194.82" fill="url(#grid)" stroke="#99b0a9"/>
      <path d="M-204 0H204M0 -97.41V97.41" stroke="#71928a"/>
      <path d="M-204 -97.41V97.41M204 -97.41V97.41" stroke="#376e67" stroke-dasharray="5 4"/>
      <text x="-220" y="5">−π</text><text x="218" y="5">π</text>
      <text y="-105">1.5</text><text y="115">−1.5</text>
      <path id="trace" stroke="#df4917" stroke-linecap="round" fill="none" stroke-width="4"/>
      <circle id="launch" r="4.5" fill="#df4917"/>
      <circle id="sample" r="6" fill="#ffefa6" stroke="#193e3c" stroke-width="2.5"/>
    </svg>
    <div class="coords" id="coords"></div>
    <div class="row"><label for="dv">Launch <output id="velocity"></output></label>
      <input id="dv" type="range" min="-.32" max=".32" step=".01" value=".26"></div>
    <div class="row"><label for="t">Probe <output id="time"></output></label>
      <input id="t" type="range" min="0" max="1" step=".001" value=".62"></div>
    <div class="row"><b>Height</b>
      <div class="switch"><button id="original">Natural</button><button id="stretch">Stretch ×1.4</button></div></div>
  </article>
  <figure>
    <h2>On the surface <span id="degrees"></span></h2>
    <div class="canvas"><canvas aria-label="Geodesic and unit normal on the bent surface"></canvas></div>
    <div class="tools"><button id="reset">Reset view</button><button id="color">Palette</button>
    <button id="mesh"></button></div>
    <div class="bend"><button id="cat">Catenoid</button>
      <input id="angle" aria-label="Bend angle in degrees" type="range" min="0" max="90" step=".5" value="30">
      <button id="hel">Helicoid</button></div>
  </figure>
</section>
<footer><b>Work so far</b><span>Solves <strong id="solves"></strong></span>
  <span>Sheet points <strong id="points"></strong></span><span>Sheet rebuilds <strong id="rebuilds"></strong></span>
  <span>Position uploads <strong id="uploads"></strong></span>
</footer>
<details><summary>Geometry and work counts</summary>
  <p>At natural height the metric is cosh²(v) (du² + dv²). Stretching the vertical coordinate by a factor a adds (a² − 1)(sin θ du + cos θ dv)². The slider labels name the original endpoints. Stretching generally destroys minimality.</p>
  <p>Launch from (−1.5, 0) with chart velocity (3, v′). Both views use the same DOP853 recording on 0 ≤ t ≤ 1. Set v′ to zero to follow the waist from a circle arc to a straight segment. The dashed edges of the chart stay separate. Drag the surface to orbit. The pale arrow gives the direction of the normal at the probe. Dashes on the surface show hidden segments.</p>
  <p id="work"></p>
  <p id="batches"></p>
  <p>Change bend and launch in one edit, keeping the selected height.</p>
  <button id="waist">Waist on the helicoid</button> <button id="example">Original launch at 30°</button>
  <p>Sheet points count samples of the two endpoint surfaces. Rebuilds count replacements after the initial mesh. Position uploads count calls to the renderer backend for sheet and tube positions, including creation. Dragging can combine several edits in a frame.</p>
  <details><summary>DOP853 license</summary><pre></pre></details>
</details>`
document.body.append(root)
const el = (id: string) => document.getElementById(id)!
const slider = (id: string) => root.querySelector<HTMLInputElement>('#' + id)!
root.querySelector('pre')!.textContent = license

const scale = 204 / Math.PI
function chart(answer: Answer) {
  let d = ''
  for (let i = 0; i <= 128; i++) {
    const [u, v] = answer.shot.curve.at(i / 128).point
    d += (i ? 'L' : 'M') + scale * u + ' ' + -scale * v
    if (!i) el('launch').setAttribute('cx', String(scale * u))
  }
  el('trace').setAttribute('d', d)
}

const run = study()
let resolution: Resolution = 160
const art = drawing(run.current, resolution)
const canvas = root.querySelector('canvas')!
const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
renderer.setClearColor(0, 0)
const scene = new T.Scene()
const view = new T.OrthographicCamera(-4, 4, 4, -4, 0.1, 60)
view.up.set(0, 0, 1)
view.position.set(9, 3, 4)
// The addon's declaration imports the repository's older bare "three".
// Vite resolves that import to three-study for this addon.
const controls = new OrbitControls(
  view as unknown as ConstructorParameters<typeof OrbitControls>[0],
  canvas,
) as OrbitControls & { addEventListener(type: 'change', fn: () => void): void; dispose(): void }
controls.enablePan = false
controls.minZoom = 0.5
controls.maxZoom = 6
const fill = new T.HemisphereLight(0xf4fbff, 0xffecd9, 1.65)
fill.position.set(0, 0, 1)
const light = new T.DirectionalLight(0xfff4e4, 2.1)
light.position.set(6, -3, 8)
const rim = new T.DirectionalLight(0xdaedff, 1.25)
rim.position.set(-4, 5, 2)
scene.add(art.group, fill, light, rim)
let closed = false
let uploads: ReturnType<typeof observePositions> | undefined
let edits = 0,
  updates = 0
type Change = Inputs & { time: number; resolution: Resolution; indigo: boolean }
const frames = frameEdits<Change>(window, (change, count) => {
  const { time, resolution: mesh, indigo: color, ...inputs } = change
  if (inputs.angle !== undefined || inputs.dv !== undefined || inputs.stretch !== undefined) {
    applyInputs(inputs, time)
  } else {
    if (mesh !== undefined) {
      art.show(run.current, mesh)
      counts()
    }
    if (time !== undefined) probe(time)
  }
  if (color !== undefined) art.recolor(color ? 'indigo' : 'lagoon')
  edits += count
  updates++
  el('batches').textContent =
    edits + ' requests including camera changes · ' + updates + ' frame updates'
  if (!uploads) return
  renderer.render(scene, view)
  const { sheet, tube } = uploads.counts
  el('uploads').textContent = sheet + ' sheet · ' + tube + ' tube'
})
function invalidate() {
  frames.edit({})
}
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h || !uploads) return
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(w, h, false)
  fit()
  invalidate()
}
function fit() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  // Keep one scale through the entire bend, including the extreme corners.
  const radius = Math.hypot(
    Math.cosh(extent),
    run.current.inputs.stretch * Math.hypot(Math.PI, extent),
  )
  const half = (radius + 0.08) * Math.max(1, h / w)
  Object.assign(view, { left: (-half * w) / h, right: (half * w) / h, top: half, bottom: -half })
  view.updateProjectionMatrix()
}
function probe(t: number) {
  const p = run.current.probe(t)
  el('sample').setAttribute('cx', String(scale * p.u))
  el('sample').setAttribute('cy', String(-scale * p.v))
  el('coords').textContent = '(u, v) = (' + p.u.toFixed(4) + ', ' + p.v.toFixed(4) + ')'
  el('time').textContent = 't = ' + t.toFixed(3)
  art.mark(p)
}
function counts() {
  const { sheetPoints, replacements, blends, tubePasses } = art.counts
  el('points').textContent = sheetPoints.toLocaleString()
  el('rebuilds').textContent = String(replacements)
  el('solves').textContent = String(run.solves)
  el('mesh').textContent = 'Mesh ' + resolution + ' × ' + resolution / 2
  el('work').textContent =
    'Sheet blends ' +
    blends +
    ' · Tube passes ' +
    tubePasses +
    ' · Accepted steps on this path ' +
    run.current.shot.report.stats.accepted
}
function applyInputs(change: Partial<Inputs>, time = slider('t').valueAsNumber) {
  const previous = run.current
  const answer = run.update(change)
  if (answer.shot !== previous.shot || !el('trace').hasAttribute('d')) chart(answer)
  art.show(answer, resolution)
  const { dv, angle, stretch } = answer.inputs
  if (stretch !== previous.inputs.stretch) fit()
  el('velocity').textContent = '(3, ' + dv.toFixed(2) + ')'
  el('degrees').textContent = +((angle * 180) / Math.PI).toFixed(1) + '°'
  el('original').setAttribute('aria-pressed', String(stretch === 1))
  el('stretch').setAttribute('aria-pressed', String(stretch !== 1))
  el('explain').textContent =
    stretch === 1
      ? 'Bend a catenoid into a helicoid. The metric stays fixed. Watch the same geodesic travel with the sheet.'
      : dv === 0
        ? 'The waist stays geodesic even under this stretch. Move the launch slider off zero to see how the endpoint changes with the bend.'
        : 'The vertical stretch changes the metric. Now each bend requires a fresh geodesic. Watch the endpoint move in the chart.'
  counts()
  probe(time)
}
const edit = frames.edit
function bend() {
  edit({ angle: (slider('angle').valueAsNumber * Math.PI) / 180 })
}
slider('angle').oninput = bend
el('cat').onclick = () => {
  slider('angle').value = '0'
  bend()
}
el('hel').onclick = () => {
  slider('angle').value = '90'
  bend()
}
slider('dv').oninput = () => edit({ dv: slider('dv').valueAsNumber })
slider('t').oninput = () => edit({ time: slider('t').valueAsNumber })
el('original').onclick = () => edit({ stretch: 1 })
el('stretch').onclick = () => edit({ stretch: 1.4 })
function example(degrees: number, dv: number) {
  slider('angle').valueAsNumber = degrees
  slider('dv').valueAsNumber = dv
  edit({ angle: (degrees * Math.PI) / 180, dv })
}
el('waist').onclick = () => example(90, 0)
el('example').onclick = () => example(30, initial.dv)
el('reset').onclick = () => controls.reset()
let indigo = false
el('color').onclick = () => {
  indigo = !indigo
  edit({ indigo })
}
el('mesh').onclick = () => {
  resolution = resolution === 160 ? 48 : 160
  edit({ resolution })
}
applyInputs({})
const observer = new ResizeObserver(resize)
controls.addEventListener('change', invalidate)
renderer
  .init()
  .then(() => {
    if (closed) {
      renderer.dispose()
      return
    }
    uploads = observePositions(renderer, art)
    observer.observe(canvas)
    resize()
  })
  .catch(error => {
    el('uploads').textContent = '3D unavailable'
    console.error(error)
  })
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    closed = true
    frames.dispose()
    observer.disconnect()
    controls.dispose()
    uploads?.dispose()
    art.dispose()
    if (uploads) renderer.dispose()
    root.remove()
  })
