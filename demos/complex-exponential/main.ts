import { complex, exp, type Complex } from 'kit/math/complex'
import {
  axes,
  curve,
  label,
  points,
  region,
  vertical,
  type Drawing,
  type Pair,
  type Pointer,
} from 'kit/figure'
import { page } from '../_shared/page/index.ts'
import { errors, partialSums, products } from './model.ts'

const MOST = 100

const p = page({
  title: 'Two roads to eᶻ',
  about:
    'Drag z. The first picture multiplies by 1 + z/N again and again, and each step adds a triangle of the same shape. The second adds the terms of the series, and each step turns by the angle of z. Both roads lead to eᶻ. The last picture shows how close they come.',
})
const N = p.slider('N', { min: 1, max: MOST, step: 1, value: 12 })
const z = p.state('z', [], () => complex(1, 2))
p.button('z = iπ', () => take(complex(0, Math.PI)))
p.button('z = 1', () => take(complex(1)))
p.button('z = 1 + 2i', () => take(complex(1, 2)))

// Up and down the imaginary axis, where eᶻ goes around the unit circle.
let time = 0
const swing = p.motion('Swing z', z, [], (_z, dt) => complex(0, 4 * Math.sin((time += dt) / 2)), {
  running: false,
})
function take(next: Complex) {
  swing.stop()
  z.set(next)
}

const pair = (w: Complex): Pair => [w.re, w.im]
const powers = p.step('powers', [z, N], (z, N) => products(z, N).map(pair))
const sums = p.step('sums', [z, N], (z, N) => partialSums(z, N).map(pair))
// The powers lie near the curve e^{tz}, for t from 0 to 1.
const limit = p.step('limit', [z], z =>
  Array.from({ length: 201 }, (_, i) => pair(exp(z.mul(i / 200)))),
)
const missed = p.step('errors', [z], z => Array.from({ length: MOST }, (_, i) => errors(z, i + 1)))

p.readout('z', [z], show)
p.readout('eᶻ', [z], z => show(exp(z)))
p.readout('The product misses by', [missed, N], (missed, N) => small(missed[N - 1]!.product))
p.readout('The sum misses by', [missed, N], (missed, N) => small(missed[N - 1]!.sum))

/** What both roads have in common: the goal and the point to drag. */
const landmarks = (z: Complex): Drawing => [
  points([pair(exp(z))], { role: 'accent', size: 12 }),
  label('e^z', pair(exp(z)), { role: 'accent' }),
  points([pair(z)], { role: 'point', size: 12 }),
  label('z', pair(z)),
]
const view = { x: [-4.2, 4.2] as Pair, y: [-4.2, 4.2] as Pair, equal: true }
const left = p.chart({
  ...view,
  caption: 'Powers of 1 + z/N',
  onView: view => middle.figure.setView(view, { home: false }),
})
const middle = p.chart({
  ...view,
  caption: 'Partial sums of the series',
  onView: view => left.figure.setView(view, { home: false }),
})
const right = p.chart({
  x: [1, MOST],
  y: [1e-14, 1e3],
  log: 'xy',
  zoom: false,
  share: 0.7,
  caption: 'Distance from eᶻ after N steps',
})

left.draw('powers of 1 + z/N', [powers, limit, z], (powers, limit, z) => [
  axes(),
  region(
    powers.slice(1).map((p, k): Pair[] => [[0, 0], powers[k]!, p]),
    { fill: 0.12, outline: true, width: 0.7 },
  ),
  curve(limit, { role: 'accent', width: 1.5, dash: [5, 4] }),
  curve(powers),
  points(powers, { role: 'curve', size: powers.length > 41 ? 3 : 5 }),
  landmarks(z),
])
middle.draw('partial sums', [sums, z], (sums, z) => [
  axes(),
  curve(sums, { role: 'second' }),
  points(sums, { role: 'second', size: 5 }),
  landmarks(z),
])
right.draw('errors', [missed, N], (missed, N) => {
  // An error of exactly 0 has no place on a logarithmic axis. The axis ends
  // where rounding takes over.
  const track = (errors: number[]) =>
    errors.map((error, i): Pair | null => (error > 0 ? [i + 1, error] : null))
  return [
    axes({ x: 'N', y: 'error', place: 'edge' }),
    vertical(N, { role: 'muted' }),
    curve(track(missed.map(({ product }) => product))),
    curve(track(missed.map(({ sum }) => sum)), { role: 'second' }),
    label('product', [30, missed[29]!.product], { side: 'n', role: 'curve' }),
    label('sum', [6, missed[5]!.sum], { side: 'w', role: 'second' }),
  ]
})

const drag = {
  press: (pointer: Pointer, z: Complex) => pointer.near([pair(z)], 18),
  move: (pointer: Pointer) => complex(...pointer.at),
}
left.grab(z, drag)
middle.grab(z, drag)
right.grab(N, {
  press: (pointer, N) => pointer.near([[N, pointer.at[1]]]),
  move: pointer => Math.round(pointer.at[0]),
})

function show(w: Complex) {
  const [re, im] = [w.re, w.im].map(t => (Math.abs(t) < 5e-4 ? 0 : t)) as [number, number]
  return `${re.toFixed(3).replace('-', '−')} ${im < 0 ? '−' : '+'} ${Math.abs(im).toFixed(3)}i`
}

function small(distance: number) {
  if (distance < 1e-14) return 'less than the rounding'
  return distance < 0.001 ? distance.toExponential(1) : distance.toPrecision(2)
}
