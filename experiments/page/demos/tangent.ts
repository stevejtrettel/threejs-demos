// demos/tangent.ts, opened with ?demo=tangent
import { axes, graph, line, points } from 'kit/figure'
import { page } from '../web/page.ts'

const p = page({ title: 'A tangent line', about: 'Drag the point, or let it run.' })
const f = p.formula('f(x) =', 'sin(a x)', ['x', 'a'])
const a = p.slider('a', { min: 0.5, max: 4, value: 1 })
const x = p.state('x', [], () => 0.7)

const slope = p.step('slope', [f, a, x], (f, a, x) => (f(x + 1e-5, a) - f(x - 1e-5, a))/2e-5)
p.readout('Slope', [slope], slope => slope.toFixed(4))
p.motion('Move the point', x, [], (x, dt) => x > 4 ? -4 : x + dt, { running: false })

const chart = p.chart({ x: [-4, 4], y: [-2, 2] })
chart.draw('chart', [f, a, x, slope], (f, a, x, slope) => [
  axes({ x: 'x', y: 'y' }),
  graph(x => f(x, a)),
  line([x, f(x, a)], [1, slope], { role: 'accent' }),
  points([[x, f(x, a)]], { size: 12 }),
])
chart.grab(x, {
  press: (pointer, x) => pointer.near([[x, f.value(x, a.value)]]),
  move: pointer => pointer.at[0],
})
