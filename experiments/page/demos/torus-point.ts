import { axes, curve, field, horizontal, multiplesOfPi, points } from 'kit/figure'
import { surface } from 'kit/math'
import { ball, cord, paint, sheet } from '../web/marks.ts'
import { page } from '../web/page.ts'
import { jump, start, torus, travel, type Angles } from './torus-point.model.ts'

const p = page({
  title: 'A point on a torus',
  about: 'Drag the point on the torus or in the square of its two angles, or let it run along a straight line in the square. Red is positive curvature and blue is negative.',
})

const r = p.slider('Tube radius r', { min: 0.1, max: 1.2, value: 0.45, step: 0.01 })
const slope = p.slider('Slope', { min: -4, max: 4, value: 1.5, step: 0.01 })

// Only angles are kept, so a change of r moves the point and its trail with the surface.
const path = p.state('point', [], () => start([5.2, 0.8]))
const shape = p.step('torus', [r], torus)

p.motion('Move along the line', path, [slope], (path, dt, slope) => {
  const speed = 1.2/Math.hypot(1, slope)
  return travel(path, [speed*dt, speed*slope*dt])
}, { running: false })

p.button('To the innermost circle', () => {
  path.change(path => jump(path, [path.at[0], Math.PI]))
})

p.readout('u, v', [path], ({ at: [u, v] }) => `${u.toFixed(3)}, ${v.toFixed(3)}`)
p.readout('Gaussian curvature', [shape, path], (shape, { at }) => shape.curvature(at[1]).toFixed(4))

const space = await p.space({ up: 'z', radius: 1.6, from: [1, -2, 1.6] })
const outside = paint('#dd9484', { bothSides: true })
const inside = paint('#86a9d6', { bothSides: true })

space.draw('torus', [shape], ({ point }) => [
  sheet(surface([0, 2*Math.PI], [-Math.PI/2, Math.PI/2], point), outside),
  sheet(surface([0, 2*Math.PI], [Math.PI/2, 3*Math.PI/2], point), inside),
])
space.draw('trail', [shape, path], ({ point }, { trail }) =>
  cord(trail.map(at => at && point(...at)), 0.012, '#333333'))
space.draw('point', [shape, path], ({ point }, { at }) => ball(point(...at), 0.05, '#e8b500'))

space.grab(path, {
  press: pointer => pointer.hit?.name === 'point' ? true : null,
  // The point is in front of the torus while it is held, so the hit cannot say what is under it.
  move: (pointer, path) => {
    const { origin, direction } = pointer.ray
    return jump(path, shape.value.under(origin.toArray(), direction.toArray()))
  },
})

// The window is a little larger than the square, so that a drag can cross a side.
const chart = p.chart({
  x: [-0.3, 2*Math.PI + 0.3],
  y: [-0.3, 2*Math.PI + 0.3],
  equal: true,
  zoom: false,
  caption: 'The angles u around the axis and v around the tube',
})

const colors = p.step('curvature colors', [shape], ({ curvature }) => field((u, v) =>
  isInSquare(u, v) ? curvatureColor(curvature(v)) : null))

chart.draw('chart', [colors, path], (colors, { at, trail }) => [
  colors,
  horizontal(Math.PI/2, { role: 'muted' }),
  horizontal(3*Math.PI/2, { role: 'muted' }),
  curve(trail, { color: '#333333' }),
  points([at], { color: '#e8b500', size: 13 }),
  axes({ x: 'u', y: 'v', place: 'edge', xTicks: multiplesOfPi(2), yTicks: multiplesOfPi(2) }),
])

chart.grab(path, {
  press: (pointer, { at: [u, v] }): Angles | null =>
    pointer.near([[u, v]]) === null ? null : [u - pointer.at[0], v - pointer.at[1]],
  move: (pointer, path, offset) => jump(path, [pointer.at[0] + offset[0], pointer.at[1] + offset[1]]),
})

function isInSquare(u: number, v: number): boolean {
  return Math.min(u, v) >= 0 && Math.max(u, v) <= 2*Math.PI
}

/** White where K = 0, toward red where K > 0 and toward blue where K < 0. */
function curvatureColor(K: number): [number, number, number] {
  const strength = Math.abs(Math.tanh(K/2))
  const [red, green, blue] = K > 0 ? [205, 80, 55] : [50, 105, 185]
  return [
    255 + strength*(red - 255),
    255 + strength*(green - 255),
    255 + strength*(blue - 255),
  ]
}
