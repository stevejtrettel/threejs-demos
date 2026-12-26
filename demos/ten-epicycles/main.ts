import { axes, curve, horizontal, points, type Pair } from 'kit/figure'
import { norm, sub } from 'kit/math'
import { page } from 'kit/page'
import {
  chain,
  distance,
  elephant,
  fourierSeries,
  HIGHEST,
  rounded,
  type Point,
  type Series,
} from './model.ts'

const TURN = 2 * Math.PI
const SECONDS = 12

const p = page({
  title: 'A curve drawn by turning circles',
  about:
    'Draw a closed curve of your own over the elephant. Keep more circles, and the chain follows it more closely.',
  notes: `
    <p>Run through the closed curve once at constant speed, for t from 0 to 2π, as a function f with complex values. Its Fourier series is</p>
    <div class="formula">f(t) = Σ c<sub>n</sub> e<sup>int</sup></div>
    <p>Each term is an arm of length |c<sub>n</sub>| that turns n times: counterclockwise for n &gt; 0, clockwise for n &lt; 0. The arms are joined end to end from the mean c<sub>0</sub>, the longest first.</p>
    <p>The chart shows |c<sub>n</sub>|. The circles kept are those on or above the dashed line. By Parseval’s theorem, no other choice of as many frequencies comes closer to f in the mean square.</p>
    <div class="formula">distance² = Σ<sub>left out</sub> |c<sub>n</sub>|² / Σ<sub>n ≠ 0</sub> |c<sub>n</sub>|²</div>
    <p>Only frequencies up to ${HIGHEST} are offered. The distance counts all of them.</p>`,
})
const count = p.slider('Circles', { min: 1, max: 2 * HIGHEST, step: 1, value: 12 })

const stroke = p.state('stroke', [], () => elephant)
const drawn = p.step('curve', [stroke], stroke => rounded(stroke))
const series = p.step('series', [drawn], fourierSeries)
const time = p.state('time', [stroke], stroke => (stroke === elephant ? 0.8 * TURN : 0))
p.motion('Turn the circles', time, [], (t, dt) => t + (dt * TURN) / SECONDS)
p.button('Elephant', () => stroke.set(elephant))
p.readout(
  'Distance from the curve',
  [series, count],
  (series, count) => `${(100 * distance(series, count)).toPrecision(2)}%`,
)

const picture = p.chart({
  x: [-4.1, 4.4],
  y: [-3.1, 3],
  equal: true,
  zoom: false,
  share: 3,
  height: 620,
})
const sizes = p.chart({
  x: [-HIGHEST - 2, HIGHEST + 2],
  y: [1e-4, 5],
  log: 'y',
  zoom: false,
  height: 300,
  caption: 'Radius of each circle, by how often it turns',
})

const original = p.step('original', [drawn], drawn =>
  curve([...drawn, drawn[0]!], { role: 'muted', width: 6, opacity: 0.25 }),
)
const tips = p.step('path of the tip', [series, count], (series, count) =>
  Array.from({ length: 1201 }, (_, k) => chain(series, count, (k / 1200) * TURN).at(-1)!),
)
picture.draw('chain', [original, tips, series, count, time], (original, tips, series, count, t) => {
  const joints = chain(series, count, t)
  const tip = joints.at(-1)!
  return [
    original,
    curve(circlesAt(joints, series), { role: 'muted', width: 1, opacity: 0.7 }),
    curve(t < TURN ? [...tips.slice(0, Math.ceil((t / TURN) * 1200)), tip] : tips, {
      role: 'accent',
      width: 3,
    }),
    curve(joints, { width: 1.5 }),
    points([tip], { role: 'accent', size: 10 }),
  ]
})

sizes.draw('radii', [series, count], ({ circles }, count) => {
  const dots = circles.map(({ n, radius }): Pair => [n, radius])
  return [
    axes({ x: 'n', y: '|c_n|', place: 'edge' }),
    horizontal(circles[count - 1]!.radius, { role: 'muted', dash: [4, 4], width: 1 }),
    points(dots.slice(count), { role: 'muted', size: 4 }),
    points(dots.slice(0, count), { role: 'accent', size: 6 }),
  ]
})

picture.grab(stroke, {
  press: (pointer, before) => ({ start: pointer.at, before }),
  move(pointer, stroke, { start, before }) {
    const last = stroke === before ? start : stroke.at(-1)!
    if (norm(sub(pointer.at, last)) < 0.08) return stroke
    return stroke === before ? [start, pointer.at] : [...stroke, pointer.at]
  },
})

function circlesAt(joints: readonly Point[], { circles }: Series) {
  return joints.slice(0, -1).map(([x, y], k): Point[] => {
    const { radius } = circles[k]!
    return Array.from({ length: 73 }, (_, j) => {
      const angle = (j / 72) * TURN
      return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)]
    })
  })
}
