import * as T from 'three-study/webgpu'
import { float, fwidth, max, min, uniform, uv, vec2 } from 'three-study/tsl'
import { axes, curve, label, line, points as dots, region, type Drawing } from 'kit/figure'
import { add, curve as path, scale, sub, surface, type Pair } from 'kit/math'
import type { Complex } from 'kit/math/complex'
import { ball, material, page, sheet, tube, type Role } from 'kit/page'
import {
  copyNear,
  curveOf,
  inCell,
  shapes,
  sumOf,
  torusOf,
  type Curve,
  type ShapeName,
  type Torus,
} from './model'

const p = page({
  title: 'Adding points on a torus',
  about:
    'The points of an elliptic curve form a torus, and there they add like vectors. On the cubic the same sum comes from drawing a line.',
  notes: `
    <p>The curve y² = 4x³ − g₂x − g₃ in complex numbers, with one point at infinity, is a torus.
    Weierstrass’s functions wrap the plane around it,</p>
    <div class="formula">z ↦ (℘(z), ℘′(z))</div>
    <p>and two numbers z give the same point when they differ by a period. The point at infinity
    is z = 0.</p>
    <h2>Two rules</h2>
    <p><b>Adding.</b> P and Q are places in the plane. Their sum is the far corner of the
    parallelogram, and any copies of P and Q lead to the same point.</p>
    <p><b>Drawing a line.</b> The line through P and Q meets the cubic once more. The sum is the
    mirror image of that third point. If P and Q agree, take the tangent.</p>
    <p>The page works out the sum in both ways, also for complex points, where the line cannot be
    drawn.</p>
    <h2>The torus</h2>
    <p>It is the flat torus with the right shape, in the 3-sphere, seen by stereographic
    projection. So the parallelogram has its true angles, though not its true size. The thin
    circles on it are the real points, which are the ones that the cubic shows.</p>`,
})

const name = p.choice('Shape', Object.keys(shapes) as ShapeName[])
const kind = p.choice('Points', ['Real', 'Complex'] as const)
const E = p.step('curve', [name], curveOf)
const torus = p.step('torus', [name], torusOf)

interface Points {
  readonly P: Pair
  readonly Q: Pair
}
const wanted = p.state('points', [], (): Points => ({ P: [0.27, 0], Q: [0.05, 0.5] }))
const points = p.step('P and Q', [wanted, kind, E], ({ P, Q }, kind, E) =>
  kind === 'Real' ? { P: E.toReal(P), Q: E.toReal(Q) } : { P, Q },
)
const sum = p.step('P + Q', [points], ({ P, Q }) => sumOf(P, Q))

const short = (x: number) =>
  x
    .toFixed(3)
    .replace(/^-0\.000$/, '0.000')
    .replace('-', '−')
const words = (point: readonly [Complex, Complex] | null) => {
  if (!point) return 'infinity'
  const { re, im } = point[0]
  if (Math.abs(im) < 5e-4) return short(re)
  return `${short(re)} ${im < 0 ? '−' : '+'} ${short(Math.abs(im))}i`
}
p.readout('x of P + Q, by adding', [E, sum], (E, sum) => words(E.onCubic(sum)))
p.readout('by the line', [E, points], (E, { P, Q }) => words(E.chordRule(P, Q)))

const roles = { P: 'curve', Q: 'second', sum: 'accent' } as const satisfies Record<string, Role>
const ZERO: Pair = [0, 0]
const letters = ['P', 'Q'] as const

// The torus

const space = await p.space({ radius: 1.02, from: [0, -3.4, 3], share: 2, caption: 'On the torus' })
// The parallelogram, by its coordinates a and b along P and Q. It may cover several copies of the cell.
const alongP = uniform(new T.Vector2())
const alongQ = uniform(new T.Vector2())
const inside = [-3, -2, -1, 0, 1, 2, 3]
  .flatMap(m => [-3, -2, -1, 0, 1, 2, 3].map(n => uv().add(vec2(m, n))))
  .map(place => {
    const [a, b] = [place.dot(alongP), place.dot(alongQ)]
    return min(min(a, a.oneMinus()), min(b, b.oneMinus()))
  })
  .reduce((most, depth) => max(most, depth), float(-1))
const painted = material('surface', {
  checks: uv().mul(vec2(8, 8)),
  marked: inside.div(max(fwidth(uv().dot(alongP)), 1e-5)).clamp(0, 1),
})
p.show('parallelogram', [points], ({ P, Q }) => {
  const area = P[0] * Q[1] - P[1] * Q[0]
  const flat = Math.abs(area) < 1e-6
  alongP.value.set(...(flat ? ([0, 0] as const) : ([Q[1] / area, -Q[0] / area] as const)))
  alongQ.value.set(...(flat ? ([0, 0] as const) : ([-P[1] / area, P[0] / area] as const)))
})
space.draw('torus', [torus], ({ at }) =>
  sheet(
    {
      ...surface([0, 1], [0, 1], (s, t) => at([s, t]).point),
      partials: (s: number, t: number) => at([s, t]),
    },
    { material: painted, samples: [161, 161] },
  ),
)
const way = (torus: Torus, from: Pair, to: Pair) =>
  path([0, 1], t => torus.at(add(from, scale(t, sub(to, from)))).point)

space.draw('real points', [torus, E], (torus, E) =>
  E.rows.map(t =>
    tube(way(torus, [0, t], [1, t]), {
      radius: 0.006,
      role: 'outline',
      closed: true,
      segments: 240,
    }),
  ),
)
space.draw('sides', [torus, points, sum], (torus, { P, Q }, sum) => [
  tube(way(torus, ZERO, P), { radius: 0.014, role: roles.P }),
  tube(way(torus, Q, sum), { radius: 0.009, role: roles.P }),
  tube(way(torus, ZERO, Q), { radius: 0.014, role: roles.Q }),
  tube(way(torus, P, sum), { radius: 0.009, role: roles.Q }),
])
space.draw('zero and the sum', [torus, sum], (torus, sum) => [
  ball(torus.at(ZERO).point, { radius: 0.035, role: 'point' }),
  ball(torus.at(sum).point, { radius: 0.05, role: roles.sum }),
])
for (const letter of letters) {
  space.draw(letter, [torus, points], (torus, points) =>
    ball(torus.at(points[letter]).point, { radius: 0.045, role: roles[letter] }),
  )
  space.grab(wanted, {
    press: pointer => (pointer.hit?.name === letter ? true : null),
    move(pointer, wanted) {
      const chart = pointer.on('torus')?.chart
      return chart ? { ...wanted, [letter]: copyNear(chart, points.value[letter]) } : wanted
    },
  })
}

// The plane that covers it

const cover = p.chart({
  x: [-1.1, 4.3],
  y: [-0.9, 3.9],
  equal: true,
  zoom: false,
  caption: 'In the plane. Drag P and Q',
})
cover.draw('plane', [E, points, sum], (E, { P, Q }, sum): Drawing => {
  const { place } = E
  const cell = (m: number, n: number) =>
    [
      [m, n],
      [m + 1, n],
      [m + 1, n + 1],
      [m, n + 1],
    ].map(p => place(p as unknown as Pair))
  const steps = [-3, -2, -1, 0, 1, 2, 3]
  const walls = steps.flatMap(k => [
    [place([-4, k]), place([4, k])],
    [place([k, -4]), place([k, 4])],
  ])
  const home = inCell(sum)
  const away = Math.hypot(home[0] - sum[0], home[1] - sum[1]) > 1e-6
  return [
    region(cell(0, 0), { fill: 0.1 }),
    curve(walls, { role: 'muted', opacity: 0.6 }),
    region([ZERO, P, sum, Q].map(place), { role: roles.sum, fill: 0.2 }),
    curve([place(ZERO), place(P)], { role: roles.P, width: 3 }),
    curve([place(Q), place(sum)], { role: roles.P }),
    curve([place(ZERO), place(Q)], { role: roles.Q, width: 3 }),
    curve([place(P), place(sum)], { role: roles.Q }),
    away
      ? [
          curve([place(sum), place(home)], { role: roles.sum, width: 1.3, dash: [4, 4] }),
          dots([place(home)], { role: roles.sum, size: 9 }),
        ]
      : [],
    dots([place(ZERO)], { size: 9 }),
    dots([place(P)], { role: roles.P, size: 13 }),
    dots([place(Q)], { role: roles.Q, size: 13 }),
    dots([place(sum)], { role: roles.sum, size: 13 }),
    label('0', place(ZERO)),
    label('P', place(P)),
    label('Q', place(Q)),
    label('P + Q', place(sum)),
  ]
})
cover.grab(wanted, {
  press: pointer => {
    const i = pointer.near(
      letters.map(letter => E.value.place(points.value[letter])),
      18,
    )
    return i === null ? null : letters[i]!
  },
  move: ({ at }, wanted, letter) => ({ ...wanted, [letter]: E.value.coordinates([at[0], at[1]]) }),
})

// The cubic

const WINDOW = { x: [-1.5, 3.4], y: [-7.5, 7.5] } as const
const STRETCH = 3
const cubic = p.chart({
  ...WINDOW,
  zoom: false,
  caption: 'On the cubic, if P and Q are real',
})
/** Where a point of the torus is in this picture, if it is real and not at infinity. */
function realPlace(E: Curve, p: Pair): Pair | null {
  const point = E.onCubic(p)
  if (!point || point.some(z => Math.abs(z.im) > 1e-6 * (1 + z.abs()))) return null
  return [point[0].re, point[1].re]
}
cubic.draw('cubic', [E, points, sum], (E, { P, Q }, sum): Drawing => {
  const [a, b, s] = [realPlace(E, P), realPlace(E, Q), realPlace(E, sum)]
  const marks: Drawing[] = []
  if (a && b) {
    const third: Pair | null = s && [s[0], -s[1]]
    const ways = [sub(b, a), third ? sub(third, a) : ([0, 1] as Pair)]
    const direction = ways.reduce((v, w) => (Math.hypot(...w) > Math.hypot(...v) ? w : v))
    marks.push(line(a, third ? direction : [0, 1], { role: 'outline', width: 1.3 }))
    if (s && third)
      marks.push(
        curve([third, s], { role: 'outline', width: 1.3, dash: [4, 4] }),
        dots([third], { role: 'muted', size: 9 }),
      )
  }
  return [
    axes({ x: 'x', y: 'y', xTicks: [], yTicks: [] }),
    curve(E.realPieces(40), { role: 'muted', width: 2 }),
    ...marks,
    a ? [dots([a], { role: roles.P, size: 13 }), label('P', a)] : [],
    b ? [dots([b], { role: roles.Q, size: 13 }), label('Q', b)] : [],
    s ? [dots([s], { role: roles.sum, size: 13 }), label('P + Q', s)] : [],
  ]
})
cubic.grab(wanted, {
  press: pointer => {
    const places = letters.map(letter => realPlace(E.value, points.value[letter]))
    const i = pointer.near(
      places.map(p => p ?? [1e6, 1e6]),
      18,
    )
    return i === null ? null : letters[i]!
  },
  move: ({ at }, wanted, letter) => ({
    ...wanted,
    [letter]: copyNear(E.value.nearestReal([at[0], at[1]], STRETCH), points.value[letter]),
  }),
})
