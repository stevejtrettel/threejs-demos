import { circle, curve as path, type Triple } from 'kit/math'
import { arrows, curve, horizontal, points, region } from 'kit/figure'
import { halfSpace, poincare, type ConformalModel, type Motion } from 'kit/math/spaces'
import { page } from 'kit/page'
import {
  along,
  angleIn,
  bounce,
  keepInside,
  rayAt,
  space,
  table,
  unfold,
  type Leg,
  type Ray,
} from './model'

type Model = ConformalModel<2>
const disk = poincare(space)
const halfPlane = halfSpace(space)

const p = page({
  title: 'Billiards in a right-angled pentagon',
  about: 'Reflect the table instead of the ball, and the path becomes one geodesic.',
  notes: `
    <p>Drag the ball, or the tip of its arrow, in either picture. Each stretch between two
    bounces has the same color on both sides.</p>
    <h2>The table</h2>
    <p>All five angles are right angles and all sides are equal. Then the area is π/2, and the
    side <i>a</i> is given by the golden ratio:</p>
    <div class="formula">cosh <i>a</i> = (1 + √5)/2</div>
    <h2>Unfolding</h2>
    <p>Four right angles fit around a point, so the reflected copies of the table tile the plane.
    At a wall, reflect the table and let the ball go straight on. Folding the copies back
    returns the path with its bounces.</p>
    <p>A path into a corner comes back the way it came, because reflections in two
    perpendicular walls make a half turn.</p>
  `,
})

const views = {
  Disk: {
    model: disk,
    table: { x: [-0.42, 0.42], y: [-0.36, 0.44] },
    plane: { x: [-1.02, 1.02], y: [-1.02, 1.02] },
    edge: [curve(circle([0, 0], 1), { role: 'axis' })],
  },
  'Half-plane': {
    model: halfPlane,
    table: { x: [-1.15, 1.15], y: [0.35, 2.45] },
    plane: { x: [-3.2, 3.2], y: [-0.05, 4] },
    edge: [horizontal(0, { role: 'axis' })],
  },
} as const

const picture = p.choice('Model', ['Disk', 'Half-plane'] as const)
const length = p.slider('Length of the path', { min: 0.5, max: 12, value: 6 })
const start = p.state('start', [], () => rayAt(disk, disk.from([-0.18, 0.16]), 0.1))
p.motion('Lengthen the path', length, [], (s, dt) => (s < 12 ? s + dt : 0.5), { running: false })

const legs = p.step('path', [start, length], bounce)
const visited = p.step('tiles', [legs], unfold)
p.readout('Bounces', [legs], legs => String(legs.length - 1))

const tiles = table.elements({ within: 6 })
const outline = table.outline()
const shapes = (motions: readonly Motion<2>[], { to }: Model) =>
  motions.map(motion => outline.map(p => to(space.act(motion, p))))
const checkerboard = p.step('tiling', [picture], picture => {
  const { model } = views[picture]
  const half = (odd: number, color: string) => {
    const motions = tiles.filter(({ word }) => word.length % 2 === odd).map(tile => tile.motion)
    return region(shapes(motions, model), { color, fill: 1 })
  }
  return [half(0, 'white'), half(1, '#d5dade')]
})

/** From red through violet to blue. A leg has the same color in both charts and at every length. */
const legColor = (k: number) => `hsl(${365 - 175 * (1 - Math.exp(-k / 5))}, 70%, 42%)`

const reach = 0.36
const handle = (start: Ray) => along(start, reach)

function ball(start: Ray, { to }: Model) {
  const [x, y] = to(handle(start))
  const [neckX, neckY] = to(along(start, 0.6 * reach))
  return [
    curve(
      path([0, 0.8 * reach], s => to(along(start, s))),
      { color: '#222', width: 3 },
    ),
    arrows(
      [
        [
          [neckX, neckY],
          [x - neckX, y - neckY],
        ],
      ],
      { color: '#222', width: 3 },
    ),
    points([to(start.at)], { color: '#222', size: 14 }),
  ]
}

const end = (at: Triple, legs: Leg[], { to }: Model) =>
  points([to(at)], { color: legColor(legs.length - 1), size: 10 })

const tableChart = p.chart({
  ...views.Disk.table,
  equal: true,
  zoom: false,
  height: 640,
  caption: 'On the table',
})
tableChart.window('table window', [picture], picture => views[picture].table)
tableChart.draw('table', [picture, start, legs], (picture, start, legs) => {
  const { model } = views[picture]
  const last = legs[legs.length - 1]!
  return [
    region(shapes([space.identity], model), { color: '#e0b050', fill: 0.2, outline: true }),
    legs.map((leg, k) =>
      curve(
        path([0, leg.length], s => model.to(along(leg.ray, s))),
        { color: legColor(k) },
      ),
    ),
    end(along(last.ray, last.length), legs, model),
    ball(start, model),
  ]
})

const planeChart = p.chart({
  ...views.Disk.plane,
  equal: true,
  zoom: false,
  height: 640,
  share: 1.3,
  caption: 'Unfolded across the tiling',
})
planeChart.window('plane window', [picture], picture => views[picture].plane)
planeChart.draw(
  'plane',
  [picture, checkerboard, start, length, legs, visited],
  (picture, checkerboard, start, length, legs, visited) => {
    const { model, edge } = views[picture]
    let from = 0
    return [
      checkerboard,
      region(shapes(visited, model), { color: '#e0b050', fill: 0.3 }),
      edge,
      curve(
        path([-9, 9], s => model.to(along(start, s))),
        { color: '#222', width: 1, opacity: 0.5 },
      ),
      legs.map((leg, k) => {
        const piece = path([from, from + leg.length], s => model.to(along(start, s)))
        from += leg.length
        return curve(piece, { color: legColor(k), width: 2.5 })
      }),
      end(along(start, length), legs, model),
      ball(start, model),
    ]
  },
)

for (const chart of [tableChart, planeChart]) {
  chart.grab(start, {
    press: (pointer, start) => {
      const { to } = views[picture.value].model
      return pointer.near([to(start.at), to(handle(start))], 18)
    },
    move: (pointer, start, grip) => {
      const target = views[picture.value].model.nearest(pointer.at)
      return grip === 0
        ? rayAt(disk, keepInside(target), angleIn(disk, start))
        : { at: start.at, toward: space.direction(start.at, target) }
    },
  })
}
