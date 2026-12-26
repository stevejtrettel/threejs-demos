import * as T from 'three-study/webgpu'
import { rods } from 'kit/three'
import { lab, slider } from '../_shared/studies/lab.ts'
import { roomStage } from '../_shared/studies/ray-room.ts'
import { lampRadius, lamps, mirrors, separations, twoPaths } from './model.ts'

const LAST = 40
const colors = ['#ffc02e', '#35d6e6']

const page = lab({
  title: 'Two rays among <em>mirrors</em>',
  description:
    'Two rays leave one point almost together. Every wall and ball is a mirror, and the lamps at the top absorb light. How many bounces until the rays have nothing to do with each other?',
  sidebar: '',
  controls:
    slider('shown', 'Bounces', 0, LAST, 0, 0.01) +
    slider('apart', 'Angle between', 0.005, 1, 0.125, 0.005) +
    slider('aim', 'Aim', -40, 40, 0, 0.1),
  hint: 'Drag to orbit',
  math: `<h2>Curved mirrors spread light</h2>
  <p>A flat mirror keeps two neighboring rays neighbors. The gap between them grows only in proportion to the distance they travel.</p>
  <p>A ball of radius r is different. Two rays that land a distance δ apart meet normals that differ by δ/r, and leave with directions that differ by about 2δ/r more. After traveling a distance L the gap has been multiplied by about 1 + 2L/r. Each ball multiplies again, so the gap grows exponentially with the number of balls met.</p>
  <p>The meeting points come from exact formulas in <code>kit/math/rays</code>. Rounding errors are multiplied in the same way as the gap, so after enough balls the path drawn is a possible path, but not the one that starts exactly here.</p>`,
})
const stage = await roomStage(page.canvas)

for (const { center, radius, color } of mirrors) {
  stage.addBall(
    center,
    radius,
    new T.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.18, clearcoat: 1 }),
  )
}
for (const center of lamps)
  stage.addBall(center, lampRadius, new T.MeshBasicMaterial({ color: '#fff3cf' }))

let paths = twoPaths(0, 0.125)
const drawing = rods(
  paths.map(path => path.points),
  { radius: 0.04, joint: 0.085, color: k => colors[k]! },
)
stage.scene.add(drawing)

let shown = 0
function setShown(value: number) {
  shown = Math.min(LAST, value)
  page.input('shown').value = String(shown)
  page.output('shown', String(Math.floor(shown)))
  if (shown === LAST) page.toggle(false)
}
function aim() {
  page.output('apart', page.value('apart') + '°')
  page.output('aim', page.value('aim') + '°')
  paths = twoPaths(page.value('aim'), page.value('apart'))
  drawing.update(paths.map(path => path.points))
}
for (const id of ['apart', 'aim']) page.input(id).addEventListener('input', aim)
page.input('shown').addEventListener('input', () => setShown(page.value('shown')))
page.el('reset').onclick = () => {
  setShown(0)
  page.toggle(true)
}
stage.onOrbit(page.invalidate)
aim()
setShown(0)

function fate(k: number) {
  const { points, end } = paths[k]!
  return end === 'absorbed' ? `at landing ${points.length - 1}` : 'never'
}

page.start(seconds => {
  if (seconds > 0 && shown < LAST) setShown(shown + 1.3 * seconds)
  // The first rod leads to the first bounce.
  drawing.showFirst(shown + 1)
  const gaps = separations(paths.map(path => path.points))
  const landed = Math.min(gaps.length - 1, Math.floor(shown + 1))
  page.el('stats').textContent =
    `${gaps[landed]!.toPrecision(2)} apart at landing ${landed} · Lamp: gold ${fate(0)}, blue ${fate(1)}`
  stage.render()
})
