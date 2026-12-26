import { complex, type Complex } from 'kit/math/complex'
import { kleinJ } from 'kit/math/lattices'
import { axes, curve, field, figure, label, points, region, type Pair } from 'kit/figure'
import { figurePage } from '../_shared/figurePage'
import { colorOfJ, edge, gridOnCurve, moves, spread, tiles, torusOf } from './model.ts'
import './style.css'

const page = figurePage(
  'The space of tori',
  'Drag τ. The first picture is the half-plane of bases, colored by the angle of j(τ) and black where j = 0. Each tile holds every lattice once, up to scale. The second is the lattice of 1 and τ, with the short basis dashed. The third is the curve y² = 4x³ − g₂x − g₃, seen as a double cover of the x-plane branched at three points and ∞.',
)
const plane = figure(page.panel(1), {
  x: [-1.05, 1.05],
  y: [0, 3.2],
  equal: true,
  title: 'The upper half-plane, colored by j',
})
const torus = figure(page.panel(1), {
  x: [-2, 2],
  y: [-2, 2],
  equal: true,
  zoom: false,
  title: 'The lattice of 1 and τ, scaled to area 1',
})
const cover = figure(page.panel(1), {
  x: [-1.6, 1.6],
  y: [-1.6, 1.6],
  equal: true,
  zoom: false,
  title: 'The x-plane under the curve, with its branch points',
})

const orange = '#c9512c'
const blue = '#2278a0'
const purple = '#8053a8'

for (const [name, move] of Object.entries(moves)) {
  page.button(name, () => take(move(tau)))
}
page.button('walk the edge', () => {
  walking = !walking
  if (walking) requestAnimationFrame(walk)
})

let tau = complex(0.32, 0.55)
let walking = false
const pair = (z: Complex): Pair => [z.re, z.im]

// These never change, so the figure draws them once for each window.
const colors = field(colorOfJ, { every: 3 })
const walls = curve(tiles(160), { color: '#1d2430', width: 0.7, opacity: 0.55 })
const home = curve(
  Array.from({ length: 121 }, (_, k) => pair(edge(k / 120, 20))),
  { color: '#1d2430', width: 2.2 },
)

function draw() {
  const E = torusOf(tau)
  const L = E.lattice
  const { reduced } = L

  plane.draw([
    colors,
    walls,
    home,
    axes({ x: 'Re τ', y: 'Im τ', place: 'edge' }),
    points([pair(reduced.tau)], { color: 'white', size: 13 }),
    points([pair(reduced.tau)], { color: orange, size: 7 }),
    points([pair(tau)], { color: '#1d2430', size: 16 }),
    points([pair(tau)], { color: 'white', size: 11 }),
    label('τ', pair(tau)),
  ])

  const [w1, w2] = L.periods.map(pair) as [Pair, Pair]
  const [v1, v2] = reduced.periods.map(pair) as [Pair, Pair]
  torus.draw([
    region([[0, 0], w1, pair(L.at(1, 1)), w2], { role: 'muted', fill: 0.2 }),
    region([[0, 0], v1, pair(reduced.periods[0].add(reduced.periods[1])), v2], {
      color: orange,
      fill: 0.12,
    }),
    points(L.pointsWithin(4).map(pair), { role: 'muted', size: 5 }),
    curve([[0, 0], w1], { color: orange, width: 3 }),
    curve([[0, 0], w2], { color: blue, width: 3 }),
    curve(
      [
        [[0, 0], v1],
        [[0, 0], v2],
      ],
      { color: '#1d2430', width: 1.6, dash: [5, 4] },
    ),
    points([pair(L.at(0.5, 0))], { color: orange, size: 9 }),
    points([pair(L.at(0, 0.5))], { color: blue, size: 9 }),
    points([pair(L.at(0.5, 0.5))], { color: purple, size: 9 }),
  ])

  const size = spread(E)
  const { first, second } = gridOnCurve(E, size)
  const [e1, e2, e3] = E.roots.map(e => pair(e.div(size))) as [Pair, Pair, Pair]
  cover.draw([
    curve(first, { color: orange, width: 1, opacity: 0.7 }),
    curve(second, { color: blue, width: 1, opacity: 0.7 }),
    points([e1], { color: orange, size: 13 }),
    points([e2], { color: blue, size: 13 }),
    points([e3], { color: purple, size: 13 }),
    label('e_1', e1),
    label('e_2', e2),
    label('e_3', e3),
  ])

  const [[a, b], [c, d]] = reduced.matrix
  page.say(
    `τ = ${written(tau)} · reduced by (${[a, b].map(whole).join(' ')} ; ${[c, d].map(whole).join(' ')}) to ${written(reduced.tau)} · j = ${written(kleinJ(tau), 1)}`,
  )
}

const whole = (n: number) => String(n).replace('-', '−')
function written(z: Complex, digits = 3) {
  const [x, y] = [z.re, Math.abs(z.im)].map(v => v.toFixed(digits))
  // Rounding can leave a sign on a zero.
  return `${x!.replace(/^-(?=[0.]*$)/, '').replace('-', '−')} ${z.im < 0 && Number(y) > 0 ? '−' : '+'} ${y}i`
}

/** Set τ by hand, which stops the walk. */
function take(next: Complex) {
  walking = false
  setTau(next)
}
function setTau(next: Complex) {
  // Below this the tiles are smaller than a pixel.
  tau = complex(next.re, Math.max(next.im, 0.04))
  draw()
}

plane.grab<true>({
  press: pointer => (pointer.near([pair(tau)], 22) === null ? null : true),
  move: pointer => take(complex(...pointer.at)),
})

let last = 0
let progress = 0.15
function walk(now: number) {
  if (!walking) {
    last = 0
    return
  }
  if (last) progress = (progress + Math.min(now - last, 100) / 9000) % 1
  last = now
  setTau(edge(progress, 2.8))
  requestAnimationFrame(walk)
}

draw()
