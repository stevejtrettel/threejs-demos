import type { Triple } from 'kit/math'
import * as T from 'three-study/webgpu'
import { attribute, mix } from 'three-study/tsl'
import {
  area,
  axes,
  graph,
  points,
  vertical,
  type Drawing,
  type Pair,
  type Pointer,
} from 'kit/figure'
import { tube } from 'kit/three'
import { arrows, balls, page, paint } from 'kit/page'
import { examples, spaceCurve, withBumps, type Bump } from './model.ts'

const REACH = 10
const p = page({
  title: 'Curvature and torsion',
  about:
    'Two functions of arc length determine a curve in space. Take hold of either graph and pull.',
  notes: `<h2>The fundamental theorem of curves</h2>
  <p>Walk along a curve at unit speed and carry three perpendicular unit vectors: the tangent T, the normal N toward which it bends, and B = T × N.</p>
  <div class="formula">T′ = κN<br>N′ = −κT + τB<br>B′ = −τN</div>
  <p>The curvature κ says how fast T turns toward N. The torsion τ says how fast N turns toward B, which is how fast the curve leaves its plane.</p>
  <p>For any two functions κ and τ these equations have one solution for each starting point and frame. So the two graphs give the curve, up to a rigid motion. Here it starts at s = 0 and is followed both ways.</p>
  <p>Where τ is positive the curve twists like an ordinary screw, and is orange. Where τ is negative it is the mirror image, and is blue. Changing the sign of τ everywhere reflects the whole curve.</p>
  <p>If both functions are constant, the curve is a helix of radius κ/(κ² + τ²).</p>`,
})

type Name = keyof typeof examples
type Part = 'curvature' | 'torsion'
/** The two graphs: a chosen example and the reader's pulls. */
interface Graphs extends Record<Part, readonly Bump[]> {
  readonly example: Name
}
const untouched = (example: Name): Graphs => ({ example, curvature: [], torsion: [] })
const graphs = p.state('graphs', [], () => untouched('Helix'))
p.choice('Start from', Object.keys(examples) as Name[], {
  of: graphs,
  read: ({ example, curvature, torsion }) => (curvature.length + torsion.length ? null : example),
  write: (_graphs, example) => untouched(example),
})
const s = p.slider('Arc length s', { min: -REACH, max: REACH, step: 0.01, value: 0 })
const width = p.slider('Width of a pull', { min: 0.3, max: 4, step: 0.1, value: 1.2 })
p.motion('Walk along the curve', s, [], (s, dt) => (s >= REACH ? -REACH : s + 1.2 * dt), {
  running: false,
})

const kappa = p.step('curvature', [graphs], ({ example, curvature }) =>
  withBumps(examples[example].curvature, curvature),
)
const tau = p.step('torsion', [graphs], ({ example, torsion }) =>
  withBumps(examples[example].torsion, torsion),
)
const solution = p.step('curve', [kappa, tau], (kappa, tau) => spaceCurve(kappa, tau, REACH))
p.readout('κ', [kappa, s], (kappa, s) => kappa(s).toFixed(2))
p.readout('τ', [tau, s], (tau, s) => tau(s).toFixed(2))

const view = { x: [-REACH, REACH] as Pair, y: [-3, 3] as Pair, zoom: false } as const
const bend = p.chart({ ...view, caption: 'Curvature κ(s)' })
const wring = p.chart({ ...view, caption: 'Torsion τ(s)' })
const space = await p.space({
  up: 'y',
  radius: 2.5,
  from: [4.6, 3.2, 8.6],
  floor: -2.9,
  caption: 'Dark: tangent T. Green: normal N. Purple: binormal B',
})

// The curve is drawn at one size, with its thickness and its arrows unchanged.

const SEGMENTS = 1200
const SIDES = 12
const SIZE = 2.75
const tints = { zero: '#e9e1cf', right: '#f0793a', left: '#3f8fd0' }
const scale = p.step(
  'scale',
  [solution],
  ({ frame }) =>
    SIZE /
    Math.max(
      ...Array.from({ length: 201 }, (_, i) => Math.hypot(...frame(REACH * (i / 100 - 1)).X)),
    ),
)
const scaled = (x: Triple, scale: number): Triple => [scale * x[0], scale * x[1], scale * x[2]]

const material = paint(tints.zero, { roughness: 0.35 })
const twist = attribute<'float'>('torsion', 'float')
material.colorNode = mix(
  mix(new T.Color(tints.zero), new T.Color(tints.right), twist.mul(1.5).clamp()),
  new T.Color(tints.left),
  twist.mul(-1.5).clamp(),
)
let thickness = 0.05
const drawing = tube(
  spaceCurve(
    () => 1,
    () => 0,
    1,
  ).path,
  { segments: SEGMENTS, sides: SIDES, radius: () => thickness, material },
)
drawing.castShadow = drawing.receiveShadow = true
drawing.geometry.setAttribute(
  'torsion',
  new T.BufferAttribute(new Float32Array((SEGMENTS + 1) * (SIDES + 1)), 1),
)
space.draw('curve', [], () => drawing)
p.show('the shape of the curve', [solution, scale, tau], (solution, scale, tau) => {
  thickness = 0.05 / scale
  drawing.scale.setScalar(scale)
  drawing.update(solution.path)
  const values = drawing.geometry.getAttribute('torsion')
  for (let k = 0; k < values.count; k++) {
    const i = Math.floor(k / (SIDES + 1))
    values.setX(k, tau(REACH * ((2 * i) / SEGMENTS - 1)))
  }
  values.needsUpdate = true
})
// The tube is open at its ends, so close them.
space.draw('ends', [solution, scale], ({ frame }, scale) =>
  balls(
    [-REACH, REACH].map(s => scaled(frame(s).X, scale)),
    { radius: 0.05, color: 'white' },
  ),
)
space.draw('frame', [solution, scale, s], ({ frame }, scale, s) => {
  const { X, T, N, B } = frame(s)
  const from = scaled(X, scale)
  const arrow = (v: Triple, color: string) => arrows([[from, v]], { radius: 0.022, color })
  return [
    balls([from], { radius: 0.095, color: 'white' }),
    arrow(T, '#2a3238'),
    arrow(N, '#4fb36a'),
    arrow(B, '#a874d8'),
  ]
})

// The graphs

const marked = (f: (s: number) => number, s: number): Drawing => [
  axes({
    yTicks: [
      [-2, '−2'],
      [0, '0'],
      [2, '2'],
    ],
  }),
  vertical(s, { role: 'accent', width: 1.5 }),
  graph(f),
  points([[s, f(s)]]),
]
bend.draw('graph of κ', [kappa, s], marked)
wring.draw('graph of τ', [tau, s], (tau, s) => [
  area(x => Math.max(tau(x), 0), { color: tints.right, fill: 0.5 }),
  area(x => Math.min(tau(x), 0), { color: tints.left, fill: 0.5 }),
  marked(tau, s),
])

for (const [chart, part, f] of [
  [bend, 'curvature', kappa],
  [wring, 'torsion', tau],
] as const) {
  chart.grab(s, {
    press: (pointer, s) => pointer.near([[s, pointer.at[1]]], 6),
    move: pointer => pointer.at[0],
  })
  // A pull is one bump on the graph as it was, and its top follows the pointer.
  chart.grab(graphs, {
    press: ({ at: [s], near }: Pointer, graphs) =>
      near([[s, f.value(s)]], 20) === null ? null : { at: s, from: f.value(s), graphs },
    move(pointer, _present, { at, from, graphs }) {
      const bump = { at, width: width.value, height: pointer.at[1] - from }
      return { ...graphs, [part]: [...graphs[part], bump] }
    },
  })
}
