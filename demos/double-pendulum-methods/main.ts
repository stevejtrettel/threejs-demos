import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import './style.css'
import { drawing, planes } from './drawing.ts'
import { methods, release } from './model.ts'

const page = lab({
  title: 'Double <em>pendulums</em>',
  description:
    'Pendulums released from rest at nearly the same angles. How long do they stay together?',
  sidebar:
    tabs(
      'plane',
      'Phase plane',
      planes.map(plane => plane.name),
    ) +
    tabs(
      'method',
      'Method',
      methods.map(method => method.name),
    ) +
    slider('first', 'First angle', -180, 180, 120) +
    slider('second', 'Second angle', -180, 180, -30),
  controls: slider('spread', 'Spread', 0, 30, 6) + slider('speed', 'Speed', 1, 60, 20),
  hint: 'Phase plane and physical space',
  math: `<h2>The mass matrix is a metric</h2>
    <p>The rods have unit length, the bobs unit mass, and gravity is 1. Two angles determine the
    positions of both bobs, a map from the plane of angles to R⁴. The Euclidean metric of R⁴ pulls
    back to the mass matrix g. Its geodesics are the motions without gravity. With the height V
    as potential energy, the Hamiltonian is H = ½ g⁻¹(p, p) + V.</p>
    <p>Gauss 4 and Midpoint are symplectic methods with step 0.05. Their energy error stays
    bounded. The adaptive method (DOP853, tolerance 10⁻⁶) uses larger steps, and its energy
    error accumulates. At a tighter tolerance it would be the most accurate of the three over the
    times you can watch here.</p>`,
})

const count = 24
const radians = Math.PI / 180
const art = drawing(page.canvas)
let method = 0
let plane = 0
let time = 0
let group = restart()

function restart() {
  time = 0
  art.clear()
  return release(
    method,
    count,
    [page.value('first') * radians, page.value('second') * radians],
    page.value('spread') * radians,
  )
}
function replay() {
  group = restart()
  page.invalidate()
}

for (const id of ['first', 'second', 'spread']) page.input(id).addEventListener('input', replay)
page.el('reset').onclick = replay
page.bind('plane', index => {
  plane = index
})
page.bind('method', index => {
  method = index
  replay()
})
page.start(seconds => {
  time += (seconds * page.value('speed')) / 10
  art.draw(group.at(time), planes[plane]!, seconds > 0)
  for (const id of ['first', 'second', 'spread']) page.output(id, page.value(id) + '°')
  page.output('speed', (page.value('speed') / 10).toFixed(1) + '×')
  page.el('stats').textContent =
    `t = ${time.toFixed(1)} · energy error ${group.energyError().toExponential(1)}`
})
