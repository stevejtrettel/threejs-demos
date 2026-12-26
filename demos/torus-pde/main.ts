import * as T from 'three-study/webgpu'
import {
  color,
  instancedArray,
  storage,
  mix,
  normalView,
  uniform,
  uint,
  varying,
  vertexIndex,
} from 'three-study/tsl'
import { lab, tabs, slider } from '../_shared/studies/lab.ts'
import { webgpu, ocean, resize } from '../_shared/studies/field.ts'
import { n, m, R, r } from './model.ts'
import { surface } from './gpu.ts'
const page = lab({
  title: 'A field on a <em>torus</em>',
  description:
    'The same step around the outer rim travels farther than it does near the hole. Watch how that changes the spread of a pulse.',
  sidebar:
    tabs('law', 'Equation', ['Heat', 'Waves', 'Reaction']) +
    tabs('metric', 'Geometry of the solver', ['Induced', 'Flat']) +
    tabs('view', 'Display', ['Surface', 'Chart', 'Both']),
  controls:
    slider('rate', 'Steps/s', 2, 900, 100, 2) +
    slider('gain', 'Contrast', 0.2, 6, 1.5, 0.1) +
    slider('spin', 'Spin', 0, 0.6, 0.12, 0.01),
  hint: 'Drag to turn the surface',
  math: `<h2>One operator, three equations</h2><div class="formula">a = 2 + 0.8 cos v<br>ds² = a² du² + r² dv²<br>Δf = fᵤᵤ / a² + ∂ᵥ(a fᵥ) / (a r²)</div>
  <p>Each latitude shares a flux with its neighbor, using the circumference halfway between them. Dividing by the local area gives the change per unit area. This preserves the integral of heat even though the cells have different sizes.</p>
  <p>Flat replaces a by 2 everywhere. Switching geometry replays the initial data. Switching display preserves time. In the chart, u runs left to right and v runs bottom to top, with the inner rim halfway up.</p>
  <p>Both views read one field. Freeze chart copies both components at the selected step while the surface keeps advancing. The time shown includes waiting for the copy and mapping its data to the CPU. At step zero we copy the initial data directly. Resetting the equation or geometry clears the copy.</p>
  <p>Heat uses forward Euler. Waves use a centered second difference with 0.1% damping per step, blue for negative and amber for positive. Reaction shows the activator in the Gray–Scott system. Each equation uses its own step size.</p>`,
})
const { canvas, value, el } = page
const renderer = await webgpu(canvas, page.status),
  sim = surface(renderer)
const world = new T.Scene(),
  camera = new T.OrthographicCamera(-3.2, 3.2, 3.2, -3.2, 0.1, 20)
camera.position.z = 8
const gain = uniform(1),
  law = uniform(0)
const snapshot = instancedArray(n * m, 'vec2')
const saved = storage(snapshot.value, 'vec2', n * m).toReadOnly()
function material(chart: boolean, field = sim.field) {
  const mat = new T.MeshBasicNodeMaterial()
  const x = vertexIndex.mod(uint(n + 1)).mod(uint(n)),
    j = vertexIndex.div(uint(n + 1))
  const y = (chart ? uint(m).sub(j) : j).mod(uint(m))
  const s = varying(field.element(y.mul(uint(n)).add(x)))
  const wave = s.x.mul(gain).mul(4)
  const shade = mix(
    color('#101a33'),
    mix(color('#24bcf6'), color('#ffb453'), wave.greaterThan(0).select(1, 0)),
    wave.abs().min(1),
  )
  const tint = ocean(law.equal(2).select(s.y.mul(2.2), s.x).mul(gain))
  const base = law.equal(1).select(shade, tint)
  mat.colorNode = chart
    ? base
    : base.mul(normalView.z.mul(0.68).add(0.32)).add(normalView.z.oneMinus().pow(3).mul(0.12))
  return mat
}
const ring = new T.Mesh(new T.TorusGeometry(R, r, m, n), material(false))
const plane = new T.Mesh(new T.PlaneGeometry(6.4, 4, n, m), material(true))
const live = plane.material,
  frozen = material(true, saved)
world.add(ring, plane)
const freeze = document.createElement('button')
freeze.textContent = 'Freeze chart'
let report = ''
function resume() {
  sim.cancel()
  plane.material = live
  freeze.textContent = 'Freeze chart'
  report = ''
  page.invalidate()
}
let flat = false,
  angle = 0.36,
  tilt = -0.86,
  due = 0
function reset(warm = false) {
  resume()
  sim.reset(law.value, flat)
  if (warm && law.value === 2) sim.advance(500)
  due = 0
  page.invalidate()
}
page.bind('law', k => {
  law.value = k
  page.input('rate').value = String([100, 38, 360][k])
  page.output('rate')
  reset(true)
})
page.bind('metric', i => {
  flat = !!i
  reset(true)
})
function display(i: number) {
  plane.visible = i !== 0
  ring.visible = i !== 1
  const both = i === 2
  ring.position.y = both ? 1.34 : 0
  ring.scale.setScalar(both ? 0.64 : 1)
  plane.position.y = both ? -1.88 : 0
  plane.scale.setScalar(both ? 0.62 : 1)
  page.input('spin').disabled = !ring.visible
  el('hint').textContent = ring.visible ? 'Drag to turn the surface' : 'u →    v ↑'
  page.invalidate()
}
page.bind('view', display, 2)
display(2)
const views = document.createElement('span')
views.style.cssText = 'display:flex;align-items:center;gap:6px'
el('view').before(views)
views.append(el('view'), freeze)
freeze.style.cssText = 'height:30px;font-size:12px;color:var(--accent);padding:0 6px'
freeze.onclick = async () => {
  if (sim.pending || plane.material === frozen) return resume()
  if (!plane.visible) {
    page.select('view', 2)
    display(2)
  }
  freeze.textContent = 'Cancel copy'
  try {
    const frame = await sim.capture()
    if (!frame) return
    snapshot.value.array.set(frame.data)
    snapshot.value.needsUpdate = true
    plane.material = frozen
    report = 'Chart ' + frame.step.toLocaleString() + ' · copy ' + frame.elapsed.toFixed(2) + ' ms'
    freeze.textContent = 'Resume chart'
  } catch (error) {
    console.error(error)
    freeze.textContent = 'Retry copy'
    report = 'Copy failed'
  }
  page.invalidate()
}
el('reset').onclick = () => reset()
canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId)
canvas.onpointermove = e => {
  if (!canvas.hasPointerCapture(e.pointerId) || !ring.visible) return
  angle += e.movementX * 0.01
  tilt += e.movementY * 0.01
  page.invalidate()
}
reset()
page.start(dt => {
  due += (dt * value('rate')) / 2
  const pairs = Math.floor(due)
  due -= pairs
  sim.advance(pairs)
  if (ring.visible) angle += dt * value('spin')
  ring.rotation.set(tilt, 0, angle)
  gain.value = value('gain')
  resize(renderer)
  renderer.render(world, camera)
  el('stats').textContent =
    (report ? report + ' · Live ' : '') + sim.step.toLocaleString() + ' steps'
})
