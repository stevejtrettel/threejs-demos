import { curve, field, label, points, type Pair } from 'kit/figure'
import { ball, balls, disks, mesh, page, rods } from 'kit/page'
import { flatTint, tint, tinted } from './colors'
import {
  RADIUS,
  clear,
  distance,
  exchanged,
  follow,
  inSpace,
  loopAround,
  moveTo,
  onLoop,
  other,
  over,
  pace,
  pathAt,
  principal,
  surfaceMesh,
  type Lift,
  type Loop,
  type Path,
  type Plane,
  type Roots,
} from './model'

const HEIGHT = 0.5
const FLOOR = -1.85
const SPEED = 0.9
const NAMES = ['a', 'b', 'c'] as const
const INK = '#23262b'
const PEARL = '#fffdf8'
const ROOT = '#d9481c'

const p = page({
  title: 'Two square roots of a cubic',
  about:
    'The surface w² = (z − a)(z − b)(z − c). Lead z once around a branch point, and the two values of w change places.',
  notes: `
    <h2>The surface</h2>
    <p>Over each z there are two values, w and −w, which meet at the branch points a, b and c.
    The height is a multiple of the real part of w and the color is its argument. Where the two
    sheets cross, both values are imaginary and their colors differ: the surface in (z, w) does not
    meet itself there.</p>
    <h2>Going around</h2>
    <p>Along a path that avoids the branch points, w continues in one way. A closed path multiplies
    it by (−1)ⁿ, where n is the sum of the turns around a, b and c.</p>
    <div class="formula">w ↦ (−1)<sup>n</sup> w</div>
    <p>The rim goes around all three, so it is a single closed curve that covers the circle twice.
    The surface is a torus with a disk removed.</p>`,
})

/** The path so far, and the loop that z is on, with the angle it has turned. */
interface Journey {
  readonly path: Path
  readonly loop: (Loop & { readonly turned: number }) | null
}

const roots = p.state('Branch points', [], (): Roots => [
  [-0.75, -0.5],
  [0.8, -0.45],
  [-0.05, 0.85],
])
const journey = p.state(
  'Path',
  [roots],
  (roots): Journey => ({ path: pathAt(principal(roots, [0.1, -1.1])), loop: null }),
  {
    // The surface has moved from under the old path. The two values of w go along with it.
    carry: ({ path: { now } }, [roots], [before]) => ({
      path: pathAt(follow(now, over(now), roots, before)),
      loop: null,
    }),
  },
)
const path = p.step('path', [journey], journey => journey.path)

const around = p.choice('Loop around', NAMES)
const looping = p.motion(
  'Loop',
  journey,
  [roots, around],
  ({ path, loop }, dt, roots, around) => {
    const on = loop ?? {
      ...loopAround(roots, NAMES.indexOf(around), over(path.now)),
      turned: 0,
    }
    const turned = on.turned + (SPEED * dt) / pace(on, on.turned)
    if (turned < 2 * Math.PI)
      return { path: moveTo(path, onLoop(on, turned), roots), loop: { ...on, turned } }
    looping.stop()
    return { path: moveTo(path, on.tip, roots), loop: null }
  },
  { running: false },
)
p.button('New path', () => journey.change(({ path }) => ({ path: pathAt(path.now), loop: null })))
p.readout('Turns', [path], ({ turns }) =>
  turns.map((t, k) => `${NAMES[k]} ${(Math.abs(t) < 0.05 ? 0 : t).toFixed(1)}`).join(', '),
)
p.readout('Values', [path], path => {
  const swapped = exchanged(path)
  if (swapped === null) return 'under way'
  return swapped ? 'swapped' : 'in place'
})

const surface = p.step('surface', [roots], roots => {
  const { mesh, w } = surfaceMesh(roots, HEIGHT)
  const colors = new Float64Array(3 * mesh.vertices)
  let largest = 0
  for (let v = 0; v < mesh.vertices; v++) {
    const [re, im] = [w[2 * v]!, w[2 * v + 1]!]
    colors.set(tint(re, im), 3 * v)
    largest = Math.max(largest, Math.hypot(re, im))
  }
  return { mesh, colors, largest }
})

const space = await p.space({
  radius: 1.95,
  center: [0, 0, -0.25],
  from: [-0.9, -2.2, 2],
  share: 2,
})
const lifted = (lift: Lift) => inSpace(lift, HEIGHT)
const onFloor = ([x, y]: Plane) => [x, y, FLOOR] as const
const wholeTrail = (path: Path) => [...path.trail, path.now] as Lift[]

space.draw('surface', [surface], ({ mesh: triangles, colors }) =>
  mesh(triangles, { material: tinted, vertex: { tint: colors } }),
)
space.draw('values', [path], path => {
  const trail = wholeTrail(path)
  const [one, two] = [path.now, other(path.now)]
  return [
    // Of two widths, so that a place that both have passed has one color.
    rods([trail.map(lifted)], { radius: 0.022, color: PEARL }),
    rods([trail.map(other).map(lifted)], { radius: 0.018, color: INK }),
    ball(lifted(one), { radius: 0.075, color: PEARL }),
    ball(lifted(two), { radius: 0.075, color: INK }),
    rods([[lifted(one), lifted(two), onFloor(over(one))]], { radius: 0.007, color: INK }),
    rods([trail.map(over).map(onFloor)], { radius: 0.015, color: INK }),
    ball(onFloor(over(one)), { radius: 0.05, color: INK }),
  ]
})
space.draw('plane', [roots], roots => [
  disks([[[0, 0, FLOOR - 0.01], [0, 0, FLOOR - 0.03], RADIUS]], { color: '#efece4' }),
  balls(roots.map(onFloor), { radius: 0.05, color: ROOT }),
])

const plane = p.chart({
  x: [-1.9, 1.9],
  y: [-1.9, 1.9],
  equal: true,
  zoom: false,
  caption: 'The z-plane',
})
plane.draw('z-plane', [roots, path], (roots, path) => [
  curve(circle(RADIUS), { role: 'muted', width: 1 }),
  curve(wholeTrail(path).map(over), { color: INK }),
  points([over(path.start)], { color: INK, size: 6 }),
  points(roots, { color: ROOT, size: 10 }),
  roots.map((root, k) => label(NAMES[k]!, root)),
  points([over(path.now)], { color: INK, size: 14 }),
  label('z', over(path.now)),
])
plane.grab(journey, {
  press: (pointer, { path }) => pointer.near([over(path.now)], 18),
  move: (pointer, present) => {
    const { path } = present
    const home = over(path.start)
    const wanted = distance(pointer.at, home) < 0.06 ? home : pointer.at
    const z = clear(
      wanted,
      0.97 * RADIUS,
      roots.value.map(root => [root, 0.1]),
    )
    return z ? { path: moveTo(path, z, roots.value), loop: null } : present
  },
})
plane.grab(roots, {
  press: (pointer, roots) => pointer.near(roots, 18),
  move: (pointer, roots, k) => {
    const others = roots.filter((_, j) => j !== k).map(root => [root, 0.35] as const)
    const z = [over(path.value.now), 0.12] as const
    const next = clear(pointer.at, 1.35, [...others, z])
    return next ? roots.map((root, j) => (j === k ? next : root)) : roots
  },
})

const values = p.chart({ x: [-1, 1], y: [-1, 1], equal: true, zoom: false, caption: 'The w-plane' })
values.window('w-window', [surface], ({ largest }) => {
  const side = [-1.05 * largest, 1.05 * largest] as const
  return { x: side, y: side }
})
const wheel = p.step('colors', [surface], ({ largest }) => {
  // The samples of a field are squares, so a ring of the paper's color smooths its edge.
  return {
    disk: field((u, v) => (Math.hypot(u, v) < largest ? flatTint(u, v) : null)),
    rim: curve(circle(largest), { role: 'background', width: 5 }),
  }
})
values.draw('w-plane', [wheel, path], (wheel, path) => {
  const w = wholeTrail(path).map(([, , u, v]): Pair => [u, v])
  const [u, v] = w.at(-1)!
  return [
    wheel.disk,
    wheel.rim,
    curve(w, { color: PEARL }),
    curve(
      w.map(([u, v]): Pair => [-u, -v]),
      { color: INK },
    ),
    points([[u, v]], { color: PEARL, size: 13 }),
    points([[-u, -v]], { color: INK, size: 13 }),
  ]
})

function circle(radius: number): Plane[] {
  return Array.from({ length: 181 }, (_, k) => [
    radius * Math.cos((k * Math.PI) / 90),
    radius * Math.sin((k * Math.PI) / 90),
  ])
}
