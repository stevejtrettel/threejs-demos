import * as T from 'three-study'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { matrix4 } from 'kit/math/lie'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { H, tumbler, type Vec } from './model.ts'

const page = lab({
  title: 'Tumbling <em>body</em>',
  description:
    'Spin a box about its middle axis and it keeps turning over. The gold path is the angular momentum as the box sees it.',
  sidebar: tabs('axis', 'Spin about', ['Long axis', 'Middle axis', 'Short axis']),
  controls:
    slider('a', 'Length', 0.4, 3, 2.3, 0.01) +
    slider('b', 'Width', 0.4, 3, 1.5, 0.01) +
    slider('c', 'Height', 0.4, 3, 0.85, 0.01) +
    slider('tilt', 'Tilt', 0, 0.6, 0.02, 0.001),
  hint: 'Drag to rotate',
  math: `<h2>The middle axis is unstable</h2>
  <p>The state is a rotation R and the angular momentum L in body axes, with dR/dt = R[Ω×] and dL/dt = L × Ω, where Ωᵢ = Lᵢ/Iᵢ. The length of L is constant, so L stays on a sphere. The energy ½ΣLᵢ²/Iᵢ is constant too, so L follows a curve where an ellipsoid meets that sphere.</p>
  <p>Near the long and short axes these curves are small loops. Near the middle axis they cross, and L travels to the opposite point and back.</p>
  <p>Each step is a product of rotations from <code>kit/math/lie</code>. The angular momentum in space is constant up to rounding, and the energy error stays bounded.</p>`,
})
const { canvas, el, value } = page

const renderer = new T.WebGLRenderer({ canvas, antialias: true })
const scene = new T.Scene()
scene.background = new T.Color('#09172a')
const camera = new T.PerspectiveCamera(32, 1, 0.1, 50)
camera.position.set(3.2, 1.6, 7.6)
// The addon's types name the older three.js. Vite gives it this one.
const controls = new OrbitControls(
  camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
  canvas,
)
controls.enablePan = false
// Keep the box above the sphere instead of in front of it.
controls.minPolarAngle = 1.15
controls.maxPolarAngle = 1.95
canvas.addEventListener('pointermove', page.invalidate)
canvas.addEventListener('wheel', page.invalidate)

const sun = new T.DirectionalLight('#fff3e0', 3)
sun.position.set(3, 5, 6)
scene.add(sun, new T.HemisphereLight('#cfe8ff', '#1a2c44', 1.8))

const faces = ['#1ca7a8', '#1ca7a8', '#e9f6f2', '#e9f6f2', '#ff6529', '#ff6529']
const box = new T.Mesh(
  new T.BoxGeometry(2, 2, 2),
  faces.map(color => new T.MeshStandardMaterial({ color, roughness: 0.45 })),
)
box.matrixAutoUpdate = false
scene.add(box)

const sphere = new T.Group()
sphere.position.y = -1.15
const ball = new T.Mesh(
  new T.SphereGeometry(1, 64, 48),
  new T.MeshStandardMaterial({
    color: '#7fb3c8',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  }),
)
const head = new T.Mesh(
  new T.SphereGeometry(0.045, 24, 16),
  new T.MeshBasicMaterial({ color: '#ffce61' }),
)
sphere.add(ball, head)
for (const [i, color] of ['#1ca7a8', '#e9f6f2', '#ff6529'].entries()) {
  const tip = new T.Vector3().setComponent(i, 1.12)
  const line = new T.BufferGeometry().setFromPoints([tip.clone().negate(), tip])
  sphere.add(new T.Line(line, new T.LineBasicMaterial({ color })))
}
scene.add(sphere)

const TRAIL = 6000
const trail = new T.BufferGeometry()
trail.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * TRAIL), 3))
const path = new T.Points(trail, new T.PointsMaterial({ color: '#ffb423', size: 0.028 }))
path.frustumCulled = false
sphere.add(path)

let axis = 1
let motion = tumbler([1, 1, 1], axis, 0)
let steps = 0
let waiting = 0

function sides(): Vec {
  return [value('a'), value('b'), value('c')]
}

/** The tabs count axes from the longest side to the shortest. */
function restart() {
  const lengths = sides()
  const longestFirst = [0, 1, 2].sort((i, j) => lengths[j]! - lengths[i]!)
  motion = tumbler(lengths, longestFirst[axis]!, value('tilt'))
  steps = 0
  waiting = 0
  record()
  page.invalidate()
}

function record() {
  trail.attributes.position!.setXYZ(steps % TRAIL, ...motion.state.L)
  trail.attributes.position!.needsUpdate = true
  steps++
  trail.setDrawRange(0, Math.min(steps, TRAIL))
}

page.bind(
  'axis',
  i => {
    axis = i
    restart()
  },
  axis,
)
el('reset').onclick = restart
for (const id of ['a', 'b', 'c', 'tilt']) page.input(id).addEventListener('input', restart)
restart()

page.start(seconds => {
  waiting += 6 * seconds
  while (waiting >= H) {
    motion.step()
    record()
    waiting -= H
  }
  const { R, L } = motion.state
  box.matrix
    .fromArray(matrix4(R, [0, 1.1, 0]))
    .scale(new T.Vector3(...sides()).multiplyScalar(0.36))
  head.position.set(...L)

  const size = canvas.clientWidth
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(size, size, false)
  controls.update()
  renderer.render(scene, camera)
  const { energy, momentum } = motion.errors()
  el('stats').textContent =
    `Energy error ${energy.toExponential(1)} · momentum error ${momentum.toExponential(1)}`
})
