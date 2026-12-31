import { axes, curve, graph, label, line, points, region, type Pair } from 'kit/figure'
import { page } from 'kit/page'
import { eigenlines, kindOf, matrix, snapped, streaks, toured } from './model'

const p = page({
  title: 'The trace–determinant plane',
  about: 'Two numbers decide the shape of every linear flow in the plane. Drag the point.',
  notes: `
    <p>The flow of x′ = Ax is known from the eigenvalues of A, and they come from its trace T and
    its determinant D:</p>
    <div class="formula">λ = T/2 ± √(T²/4 − D)</div>
    <p>Above the parabola D = T²/4 they are complex, and the flow spirals. Between it and the axis
    they are real with one sign. Below the axis they have opposite signs, which makes a saddle.
    Left of the middle everything runs in, and right of it everything runs out.</p>
    <p>Two matrices at the same point show the same flow in other coordinates, except on the
    parabola. There the picture shows the matrix with one eigendirection, not the multiple of the
    identity.</p>
    <p>Dashed lines are the directions that the flow keeps.</p>`,
})

const T = [-4.4, 4.4] as const
const D = [-3.1, 4.9] as const
const HALF: Pair = [3.4, 2.2]
const COUNT = 1100

const at = p.state('T and D', [], (): Pair => toured([-1.6, 3.4], 0))
const time = p.state('time', [], () => 0)
p.motion('Flow', time, [], (time, dt) => time + dt)
p.motion('Tour', at, [], toured)
p.readout('Kind', [at], kindOf)
const signed = (x: number) =>
  x
    .toFixed(2)
    .replace(/^-0\.00$/, '0.00')
    .replace('-', '−')
p.readout('T', [at], ([T]) => signed(T))
p.readout('D', [at], ([, D]) => signed(D))
p.readout('A', [at], at =>
  matrix(at)
    .map(row => row.map(signed).join('  '))
    .join('  |  '),
)

const portrait = p.chart({
  x: [-HALF[0], HALF[0]],
  y: [-HALF[1], HALF[1]],
  equal: true,
  zoom: false,
  share: 2,
  height: 900,
})
portrait.draw('flow', [at, time], (at, time) => [
  axes({ xTicks: [], yTicks: [] }),
  streaks(at, time, HALF, COUNT).map((pieces, i) =>
    curve(pieces, { width: 1.4, opacity: 0.3 + 0.35 * i }),
  ),
  eigenlines(at).map(direction =>
    line([0, 0], direction, { role: 'outline', width: 1.2, dash: [5, 6] }),
  ),
  // With determinant zero a whole line stands still.
  at[1] === 0 ? line([0, 0], [matrix(at)[0][1], -matrix(at)[0][0]], { role: 'outline' }) : [],
  points([[0, 0]]),
])

const plane = p.chart({ x: T, y: D, zoom: false, caption: 'Trace and determinant' })
const parabola = (T: number) => T ** 2 / 4
const spirals = Array.from({ length: 81 }, (_, i): Pair => {
  const T = -2 * Math.sqrt(D[1]) * (1 - i / 40)
  return [T, parabola(T)]
})
const names: readonly [string, Pair][] = [
  ['spiral sinks', [-1.7, 3.6]],
  ['spiral sources', [1.7, 3.6]],
  ['nodal sinks', [-3.3, 1]],
  ['nodal sources', [3.3, 1]],
  ['saddles', [-2.2, -1.6]],
]
plane.draw('plane', [at], at => [
  region(spirals, { fill: 0.1 }),
  region(
    [
      [T[0], 0],
      [T[1], 0],
      [T[1], D[0]],
      [T[0], D[0]],
    ],
    { role: 'second', fill: 0.12 },
  ),
  axes({ x: 'T', y: 'D', xTicks: [], yTicks: [] }),
  graph(parabola, { role: 'outline', width: 1.5 }),
  names.map(([name, place]) => label(name, place, { side: 'over', role: 'muted' })),
  points([at], { role: 'accent', size: 14 }),
])
plane.grab(at, {
  press: pointer => (pointer.near([at.value], 24) === null ? null : true),
  move: ({ at: [x, y] }) =>
    snapped([Math.max(-4.3, Math.min(4.3, x)), Math.max(-3, Math.min(4.8, y))]),
})
