import { attribute, color, mix, step, uniform } from 'three-study/tsl'
import { axes, curve as line, horizontal, points, vertical } from 'kit/figure'
import { curve, type Triple } from 'kit/math'
import { mesh, page, paint, tube } from 'kit/page'
import {
  dumbbell,
  eigenfunction,
  eigenvalue,
  nodalLines,
  onVertices,
  profile,
  spectrum,
  type Mode,
} from './model.ts'
import { notes } from './notes.ts'

const narrowest = 0.04
const widest = 0.8
const highest = 12.8

const p = page({
  title: 'How a dumbbell vibrates',
  about:
    'An eigenfunction of the Laplacian swings between blue and red, and stays at rest along the black nodal lines. Narrow the neck, and the lowest tone falls to zero.',
  notes,
})

const neck = p.slider('Neck radius', { min: narrowest, max: widest, step: 0.01, value: 0.25 })
const mode = p.state('mode', [], (): Mode => ({ planes: 0, circles: 1 }))
p.choice('Nodal circles', [0, 1, 2, 3], {
  of: mode,
  read: mode => mode.circles,
  write: (mode, circles) => ({ ...mode, circles }),
})
p.choice('Nodal planes', [0, 1, 2], {
  of: mode,
  read: mode => mode.planes,
  write: (mode, planes) => ({ ...mode, planes }),
})

const shape = p.step('shape', [neck], neck => profile(neck))
const surface = p.step('surface', [shape], shape => dumbbell(shape))
const f = p.step('eigenfunction', [shape, mode], eigenfunction)
const lambda = p.step('eigenvalue', [shape, mode], eigenvalue)
p.readout('Eigenvalue', [lambda], lambda => lambda.toFixed(3))

// The phase is kept, not the time, so that moving the neck changes the pitch without a jump.
const phase = p.state('phase', [], () => 0)
p.motion('Vibration', phase, [lambda], (phase, dt, lambda) => phase + 1.5 * Math.sqrt(lambda) * dt)

const swing = uniform(1)
const height = attribute<'float'>('height', 'float').mul(swing)
const strength = height.abs().clamp(0, 1)
const skin = paint('white', { roughness: 0.45 })
skin.colorNode = mix(
  color('#f3ead8'),
  mix(color('#1b4f9c'), color('#c4391d'), step(0, height)),
  strength.mul(strength.oneMinus().add(1)), // rises fast at first, so that low waves show
)
p.show('color', [phase], phase => {
  swing.value = Math.cos(phase)
})

const space = await p.space({ radius: 2.1, floor: -1, from: [0.3, -1, 0.35], share: 2.4 })
space.draw('dumbbell', [surface, f, mode], (surface, f, mode) =>
  mesh(surface, { material: skin, vertex: { height: onVertices(f, mode) } }),
)
space.draw('nodal lines', [shape, f, mode], (shape, f, mode) => {
  const { circles, meridians } = nodalLines(shape, f, mode)
  const ink = { radius: 0.014, color: '#20242a' }
  return [
    circles.map(circle => tube(curve([0, 2 * Math.PI], circle), { ...ink, closed: true })),
    meridians.map(meridian => tube(through(meridian), ink)),
  ]
})

/** The curve that joins the points in order. */
function through(list: Triple[]) {
  return curve([0, list.length - 1], t => {
    const i = Math.min(Math.floor(t), list.length - 2)
    return list[i]!.map((x, k) => x + (t - i) * (list[i + 1]![k]! - x)) as unknown as Triple
  })
}

const necks = Array.from({ length: 32 }, (_, i) => 0.02 + (widest - 0.02) * (i / 31) ** 1.5)
const branches = spectrum(necks, highest)

const chart = p.chart({
  x: [0, widest + 0.02],
  y: [0, highest],
  zoom: false,
  caption: 'λ against the neck radius. Dashed: two spheres',
})
// Close up unless the chosen mode is out of sight there, so that the fall of the lowest shows.
chart.window('range', [lambda], lambda => {
  const top = lambda < 3.2 ? 3.4 : highest
  return { y: [-0.03 * top, top] }
})
chart.draw('spectrum', [neck, mode, lambda], (neck, mode, lambda) => [
  [0, 2, 6, 12].map(level => horizontal(level, { role: 'muted', dash: [3, 5] })),
  vertical(neck, { role: 'muted' }),
  branches.map(({ points }) => line(points, { width: 1.5, opacity: 0.55 })),
  branches
    .filter(b => same(b, mode))
    .map(({ points }) => line(points, { role: 'accent', width: 3 })),
  axes({ place: 'edge', yTicks: [0, 2, 6, 12].map(y => [y, `${y}`]) }),
  points([[neck, lambda]], { role: 'accent', size: 11 }),
])
chart.grab(neck, {
  press: (pointer, neck) => pointer.near([[neck, pointer.at[1]]], 10),
  move: pointer => pointer.at[0],
})

function same(a: Mode, b: Mode) {
  return a.planes === b.planes && a.circles === b.circles
}
