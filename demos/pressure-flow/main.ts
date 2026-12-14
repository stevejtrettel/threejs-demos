import * as T from 'three-study/webgpu'
import {
  color,
  mix,
  positionGeometry,
  uniform,
  uint,
  varying,
  vec2,
  vec3,
  vertexIndex,
  uv,
} from 'three-study/tsl'
import { lab, tabs, slider } from '../_shared/studies/lab.ts'
import { webgpu, resize } from '../_shared/studies/field.ts'
import { fluid } from './gpu.ts'
import { n } from './model.ts'
const page = lab({
  title: 'Incompressible <em>flow</em>',
  description:
    'Stir two inks together. Pressure redirects the fluid so that each tiny square sends out as much as it takes in.',
  sidebar:
    tabs('preset', 'Initial velocity', ['Dipoles', 'Shear', 'Cells']) +
    tabs('field', 'Field', ['Dye', 'Curl', 'Pressure']) +
    tabs('dots', 'Tracers', ['Off', '65,536']),
  controls:
    slider('iterations', 'Iterations', 2, 100, 32, 2) +
    slider('nu', 'Viscosity', 0, 0.2, 0.008, 0.002) +
    slider('rate', 'Steps/s', 1, 60, 28),
  hint: 'Drag to stir',
  math: `<h2>Finding the pressure</h2><div class="formula">uₜ + (u · ∇)u = ν Δu − ∇p + f<br>∇ · u = 0</div>
  <p>Each step traces fluid backward through the periodic square, interpolates its velocity and dye, adds your impulse and diffuses velocity. Bilinear transport also smooths fine detail even at zero viscosity.</p>
  <p>Store normal velocities on faces and pressure at centers. If D measures net outflow and G takes pressure differences across faces, DG is exactly the five-point Laplacian.</p>
  <div class="formula">DG p = D u* &nbsp; → &nbsp; u = u* − G p</div>
  <p>Weighted Jacobi iterations start from the previous pressure. The numbers below the image measure RMS divergence before and after this approximate solve. Try reducing the iteration count while stirring. The dots sample this same velocity with midpoint steps. Units are grid cells and solver steps.</p>`,
})
const { canvas, value, el } = page
const renderer = await webgpu(canvas, page.status),
  sim = fluid(renderer)
const world = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
camera.position.z = 4
const mat = new T.MeshBasicNodeMaterial(),
  mode = uniform(0)
const i = vertexIndex,
  x = i.mod(uint(n)),
  y = i.div(uint(n)),
  s = sim.field.element(i)
const right = sim.field.element(y.mul(uint(n)).add(x.add(uint(1)).mod(uint(n))))
const down = sim.field.element(y.add(uint(1)).mod(uint(n)).mul(uint(n)).add(x))
const curl = right.y.sub(s.y).sub(down.x).add(s.x)
const signed = mix(curl.mul(2), sim.pressure.element(i).mul(0.26), mode.equal(2).select(1, 0))
const dye = mix(color('#167ebb'), color('#ff7342'), s.z).mul(s.w.mul(0.8).add(0.23))
mat.colorNode = varying(
  mode
    .equal(0)
    .select(
      dye,
      mix(
        color('#08142c'),
        mix(color('#23ddda'), color('#ffad58'), signed.step(0)),
        signed.abs().min(1),
      ),
    ),
)
world.add(new T.Mesh(new T.PlaneGeometry(2, 2, n - 1, n - 1), mat))
const dot = new T.MeshBasicNodeMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
})
dot.positionNode = vec3(sim.dots.div(n).mul(2).sub(1).mul(vec2(1, -1)).add(positionGeometry.xy), 0.1)
dot.opacityNode = uv().sub(0.5).length().mul(-2).add(1).max(0).mul(0.48)
const points = new T.Mesh(new T.PlaneGeometry(0.006, 0.006), dot)
points.count = sim.count
points.frustumCulled = false
points.visible = false
world.add(points)
let kind = 0,
  due = 0,
  steps = 0,
  pending = false,
  version = 0
function reset() {
  version++
  sim.reset(kind)
  due = steps = 0
  el('stats').textContent = ''
  page.invalidate()
}
page.bind('preset', (j) => {
  kind = j
  reset()
})
page.bind('field', (j) => (mode.value = j))
page.bind('dots', (j) => (points.visible = !!j))
el('reset').onclick = reset
let last = new T.Vector2()
function location(e: PointerEvent) {
  const box = canvas.getBoundingClientRect()
  return new T.Vector2(e.clientX - box.left, e.clientY - box.top).multiplyScalar(n / box.width)
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  last = location(e)
}
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  const z = location(e),
    d = z.clone().sub(last).multiplyScalar(0.19).clampLength(0, 1.5)
  sim.force.value.set(z.x, z.y, d.x, d.y)
  last = z
}
reset()
page.start((dt) => {
  due += dt * value('rate')
  sim.nu.value = value('nu')
  while (due >= 1) {
    sim.step(value('iterations') / 2)
    due--
    steps++
    sim.force.value.set(0, 0, 0, 0)
    if (!pending && steps % 12 === 1) {
      const id = version
      pending = true
      sim
        .diagnostic()
        .then(([a, b]) => {
          if (id === version)
            el('stats').textContent = 'RMS div  ' + a.toExponential(1) + ' → ' + b.toExponential(1)
        })
        .finally(() => (pending = false))
    }
  }
  resize(renderer)
  renderer.render(world, camera)
})
