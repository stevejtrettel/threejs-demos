import { arrows, axes, curve, label, line, points, region, type Window } from 'kit/figure'
import { page } from 'kit/page'
import type { Lattice } from 'kit/math/lattices'
import { chord, realCurve, third, wrapped, type Pair } from './model'

type Places = readonly [Pair, Pair]
type Style = { color: string; opacity?: number }

const p = page({
  title: 'Adding points on a cubic',
  about: 'Drag P and Q in either picture. In the plane they add by a line, in ℂ/Λ as vectors.',
  notes: `
    <h2>One group, seen twice</h2>
    <div class="formula">z ↦ (℘(z), ℘′(z)), &nbsp; ℂ/Λ → { y² = 4x³ − g₂x − g₃ }</div>
    <p>This is an isomorphism of groups. The line through P and Q meets the cubic once more, and P + Q
    is the reflection of that point in the x-axis. The picture of the plane finds P + Q in this way,
    from x and y alone. The picture of ℂ/Λ adds the two vectors, and a vector that leaves the cell comes
    back at the opposite side.</p>
    <h2>The real points</h2>
    <p>If g₂³ > 27g₃², the cubic has two pieces and Λ is rectangular. The oval is the line at height ω₂/2.
    If g₂³ < 27g₃², there is one piece, and ω₂ lies above the middle of ω₁. The real points are then
    only the lower edge, which is also the upper edge. Between the two a period becomes infinite:
    ω₁ if the oval joins the other piece, and ω₂ if it shrinks to a point.</p>`,
})

const g2 = p.slider('g₂', { min: -4, max: 8, step: 0.01, value: 5 })
const g3 = p.slider('g₃', { min: -4, max: 4, step: 0.01, value: -1 })

const view = { x: [-2.1, 2.9], y: [-6.5, 6.5] } as const
const stretch = 2.6 // how many units of y are drawn as long as one of x
const ink = '#2c3a42'
const colors = { P: '#12808f', Q: '#cf8310', sum: '#b3263e' }
const dot = (at: Pair, color: string, opacity = 1) => points([at], { color, opacity, size: 13 })

// Where the reader put P and Q. The points themselves are the nearest ones on the curve,
// so a curve that moves away and comes back finds them where they were.
const places = p.state('P and Q', [], (): Places => [
  [-1.05, 1.1],
  [1.4, 2.5],
])
const cubic = p.step('The curve', [g2, g3], realCurve)
const pair = p.step('The points', [cubic, places], (cubic, places) => ({
  P: cubic.nearest(places[0], stretch),
  Q: cubic.nearest(places[1], stretch),
}))
const move = (places: Places, index: number, to: Pair): Places =>
  index === 0 ? [to, places[1]] : [places[0], to]

const plane = p.chart({ ...view, height: 520, caption: 'y² = 4x³ − g₂x − g₃' })
plane.draw('cubic', [cubic, pair], ({ g2, pieces }, { P, Q }) => {
  const R = third(P.at, Q.at, g2)
  return [
    axes({ x: 'x', y: 'y', xTicks: [], yTicks: [] }),
    line(P.at, chord(P.at, Q.at, g2), { role: 'muted' }),
    pieces.map(piece => curve(piece, { color: ink })),
    R ? reflection(R) : [],
    dot(P.at, colors.P),
    dot(Q.at, colors.Q),
    label('P', P.at),
    label('Q', Q.at),
  ]
})
function reflection([x, y]: Pair) {
  return [
    curve(
      [
        [x, y],
        [x, -y],
      ],
      { role: 'muted', dash: [5, 5] },
    ),
    points([[x, y]], { role: 'muted', size: 8 }),
    dot([x, -y], colors.sum),
    label('P + Q', [x, -y]),
  ]
}
plane.grab(places, {
  press: pointer => pointer.near([pair.value.P.at, pair.value.Q.at]),
  move: (pointer, places, index) => move(places, index, pointer.at),
})

const torus = p.chart({
  x: [0, 1],
  y: [0, 1],
  equal: true,
  zoom: false,
  height: 520,
  caption: 'ℂ/Λ',
})
torus.window('cell', [cubic], ({ L }) => {
  const { re, im } = L.at(1, 1)
  const room = 0.12 * Math.max(re, im)
  return { x: [-room, re + room], y: [-room, im + room] }
})
const inCell = (L: Lattice, [s, t]: Pair): Pair => {
  const { re, im } = L.at(s, t)
  return [re, im]
}
torus.draw('sum', [cubic, pair], ({ L, levels }, { P, Q }) => {
  const at = (place: Pair) => inCell(L, place)
  const p: Pair = [P.s, P.t]
  const q: Pair = [Q.s, Q.t]
  const sum: Pair = [(P.s + Q.s) % 1, P.t + Q.t]
  const spots = [
    { name: 'P', place: p, color: colors.P },
    { name: 'Q', place: q, color: colors.Q },
    { name: 'P + Q', place: sum, color: colors.sum },
  ]
  // Along one line a parallelogram is flat, so there the vectors are drawn one after the other.
  const flat = P.t === 0 && Q.t === 0
  const sides = flat
    ? [vector(at, p, q, 24, { color: colors.Q })]
    : [
        vector(at, p, q, 12, { color: colors.Q, opacity: 0.45 }),
        vector(at, q, p, 12, { color: colors.P, opacity: 0.45 }),
        vector(at, [0, 0], q, 12, { color: colors.Q }),
      ]
  return [
    region([at([0, 0]), at([1, 0]), at([1, 1]), at([0, 1])], {
      role: 'muted',
      fill: 0.1,
      outline: true,
    }),
    [...levels, 1].map(t => curve([at([0, t]), at([1, t])], { color: ink })),
    sides,
    vector(at, [0, 0], p, 12, { color: colors.P }),
    spots.map(({ place: [s, t], color }) => (t % 1 === 0 ? dot(at([s, 1 - t]), color, 0.35) : [])),
    spots.map(({ place, color }) => dot(at(place), color)),
    spots.map(({ name, place }) => label(name, at(place))),
    label('0', at([0, 0]), { side: 'sw' }),
    label('ω_1', at([1, 0]), { side: 'se' }),
    label('ω_2', at([0, 1]), { side: 'nw' }),
  ]
})

/**
 * The vector d drawn from a in the cell, both in the coordinates (s, t). It leaves at one side and
 * returns at the opposite one. Along the real points it is drawn some pixels below them, and
 * otherwise it stops at the rim of the dot, so that its head can be seen.
 */
function vector(at: (place: Pair) => Pair, a: Pair, d: Pair, below: number, style: Style) {
  const pieces = wrapped(a, d)
  return (w: Window) =>
    pieces.map(([from, by], k) => {
      const flat = d[1] === 0
      const last = k === pieces.length - 1
      const [x0, y0] = w.toPixel(at(from))
      const [x1, y1] = w.toPixel(at([from[0] + by[0], from[1] + by[1]]))
      const drop = flat ? below : 0
      const length = Math.hypot(x1 - x0, y1 - y0)
      const kept = last && !flat ? Math.max(0, 1 - 7 / length) : 1
      const start = w.fromPixel([x0, y0 + drop])
      const end = w.fromPixel([x0 + kept * (x1 - x0), y0 + kept * (y1 - y0) + drop])
      return last
        ? arrows([[start, [end[0] - start[0], end[1] - start[1]]]], style)
        : curve([start, end], style)
    })
}

torus.grab(places, {
  // The lower edge is also the upper edge, so a point there can be taken at either.
  press: pointer => {
    const { P, Q } = pair.value
    const places: Pair[] = [
      [P.s, P.t],
      [Q.s, Q.t],
      [P.s, P.t || 1],
      [Q.s, Q.t || 1],
    ]
    return pointer.near(places.map(place => inCell(cubic.value.L, place)))
  },
  move: (pointer, places, index) =>
    move(places, index % 2, cubic.value.nearestInCell(pointer.at).at),
})
