import type { EventDispatcher } from 'three-study/webgpu'
import { lab, slider } from '../_shared/studies/lab.ts'
import { duration } from './model.ts'
import { scene } from './scene.ts'

const page = lab({
  title: 'Light near a <em>black hole</em>',
  description:
    'Three cones of light leave one point. Narrow them and the rays bend, then circle the hole, then fall in.',
  sidebar: '',
  controls:
    slider('aim', 'Aim', 300, 900, 560) + slider('time', 'Time', 0, duration, duration, 0.1),
  hint: 'Drag to rotate · Scroll to zoom',
  math: `<h2>Schwarzschild light rays</h2>
    <p>In units with G = c = 1, the hole of mass M has metric
    ds² = −(1 − 2M/r) dt² + dr²/(1 − 2M/r) + r² dΩ². Here M = ½, so the horizon is the
    sphere r = 1. The glass sphere r = 3/2 holds the unstable circular orbits of light.</p>
    <p>Each ray is a geodesic of the optical metric h/(1 − 2M/r) on space. Its arc length is
    the time t, so all rays are drawn at the same moment. Light needs infinite time t to reach
    the horizon. The drawing stops a ray 1% outside it.</p>
    <p>A ray leaves in direction (a, cos φ, sin φ), where a is the value of Aim, reduced by 10%
    and 20% for the outer two cones.</p>`,
})

try {
  const view = await scene(page.canvas)
  function aim() {
    const value = page.value('aim') / 100
    const swallowed = view.aimAt(value)
    page.output('aim', value.toFixed(2))
    page.el('stats').textContent = swallowed ? `${swallowed} rays fall in` : 'Every ray escapes'
    page.invalidate()
  }
  const time = page.input('time')
  page.input('aim').oninput = aim
  time.oninput = () => page.toggle(false)
  page.el('reset').onclick = () => {
    time.value = '0'
    page.toggle(true)
  }
  const controls = view.controls as unknown as EventDispatcher<{ change: {} }>
  controls.addEventListener('change', page.invalidate)
  aim()
  page.toggle(false)
  page.start(seconds => {
    if (seconds > 0) {
      time.value = String((page.value('time') + 6 * seconds) % duration)
      page.output('time', page.value('time').toFixed(1))
    }
    view.draw(page.value('time'))
  })
} catch (error) {
  page.status.textContent = String(error)
  throw error
}
