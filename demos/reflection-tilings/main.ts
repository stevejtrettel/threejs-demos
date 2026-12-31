import * as T from 'three-study/webgpu'
import { dot, float, Fn, If, Loop, mix, positionLocal, uniform, vec3 } from 'three-study/tsl'
import { circle, surface, type Pair, type Triple } from 'kit/math'
import { curve, horizontal, points, region } from 'kit/figure'
import { balls, inScheme, page, paint, rods, sheet } from 'kit/page'
import {
  clip,
  images,
  outside,
  pattern,
  picture,
  settle,
  stand,
  tileAt,
  tiles,
  trace,
  type Picture,
  type View,
} from './model'

const p = page({
  title: 'Three mirrors',
  about:
    'Three mirrors make a triangle, and its reflections fill a sphere, a flat plane or a hyperbolic plane. Drag the orange point, or the pattern.',
  notes: `
    <p>The mirrors meet at angles π/a, π/b and π/c, so that whole numbers of triangles fit
    around each corner. The angle sum decides where the triangle lives:</p>
    <div class="formula">1/a + 1/b + 1/c &gt; 1, &nbsp; = 1, &nbsp; or &nbsp; &lt; 1</div>
    <p>on a sphere, in the flat plane, or in the hyperbolic plane.</p>
    <h2>The orange point</h2>
    <p>All its mirror images are drawn, and each is joined to its neighbors across the three
    walls. At the same distance from every wall, or at a corner, all the edges of the pattern
    have one length. On the sphere these are the regular and semiregular solids: try 2, 3, 5.</p>
    <h2>The pictures</h2>
    <p>The hyperboloid is x² + y² − z² = −1. Seen from the point (0, 0, −1) it is Poincaré’s
    disk, with true angles. Seen from the center (0, 0, 0) it is Klein’s, with straight lines.
    The same two views of the sphere are stereographic and central projection.</p>
  `,
})

const orders = { min: 2, max: 8, step: 1 }
const a = p.slider('a', { ...orders, value: 2 })
const b = p.slider('b', { ...orders, value: 3 })
const c = p.slider('c', { ...orders, value: 7 })
const choice = p.choice('Picture', ['True angles', 'Straight lines', 'Half-plane'] as const)

const mirrors = p.step('mirrors', [a, b, c], (a, b, c) => pattern([a, b, c]))
const point = p.state('point', [mirrors], ({ group }): Triple => group.center)
const view = p.state('view', [mirrors], ({ group }): View => ({
  motion: group.space.identity,
  flipped: false,
}))
p.button('Equal distances', () => point.set(mirrors.value.group.center))
for (const [k, name] of ['a', 'b', 'c'].entries()) {
  p.button(`Corner ${name}`, () => point.set(mirrors.value.group.corners[k]!))
}
p.motion(
  'Move the pattern',
  view,
  [mirrors],
  (view, dt, mirrors) => {
    const { space } = mirrors.group
    const speed = space.curvature === 0 ? 1 : 0.3
    const step = space.translation(space.origin, space.point([speed * dt, 0.4 * speed * dt]))
    return settle(mirrors, { ...view, motion: space.mul(step, view.motion) })
  },
  { running: false },
)

const shown = p.step('picture', [mirrors, choice], ({ group }, choice) =>
  picture(group.space, choice),
)
p.readout('This is', [shown], shown => shown.name)
const laid = p.step('tiles', [mirrors, view], tiles)
const drawn = p.step('images', [mirrors, laid, point], images)

const { DARK, LIGHT, INK, ORANGE } = inScheme({
  bright: { DARK: '#9fb8c4', LIGHT: '#f4efe4', INK: '#17324a', ORANGE: '#e0671c' },
  dark: { DARK: '#2c3e4a', LIGHT: '#4d6675', INK: '#e6dfd0', ORANGE: '#f08a4b' },
})

const chart = p.chart({
  x: [-1.02, 1.02],
  y: [-1.02, 1.02],
  equal: true,
  zoom: false,
  height: 720,
  share: 1.9,
})
chart.window('window', [shown], ({ window }) => window)

const checkerboard = p.step('checkerboard', [mirrors, laid, shown], (pattern, laid, shown) => {
  const { space, center } = pattern.group
  const { model, size, least, window } = shown
  // Stereographic projection turns the tile around its pole inside out. Its color is
  // the ground, and the tiles of the other color are drawn.
  const pole = space.curvature > 0 && least < 0 ? tileAt(pattern, laid, [-1, 0, 0]) : null
  const ground = pole?.dark ?? false
  const loops: Pair[][] = []
  for (const { motion, dark } of laid) {
    const drawn = size(space.act(motion, center))
    if (dark === ground || drawn < 0.012) continue
    const outline = drawn > 0.25 ? pattern.outline : pattern.rough
    const loop = clip(
      outline.map(p => space.act(motion, p)),
      least,
    )
    if (loop.length > 2) loops.push(loop.map(model.to))
  }
  return [
    region(outside(space, window), { color: ground ? DARK : LIGHT, fill: 1 }),
    region(loops, { color: ground ? LIGHT : DARK, fill: 1 }),
  ]
})

const lines = p.step(
  'lines',
  [mirrors, drawn, shown],
  ({ group }, { points: images, segments }, shown) => {
    const { model, size, least } = shown
    const { space } = group
    // Lines and points grow thinner as the picture grows smaller, in three steps.
    const steps = [
      { from: 0.35, to: Infinity, width: 2.4, dot: 8, step: 0.05 },
      { from: 0.12, to: 0.35, width: 1.3, dot: 4.5, step: 0.2 },
      { from: 0.03, to: 0.12, width: 0.6, dot: 2, step: 0.6 },
    ]
    return steps.map(({ from, to, width, dot, step }) => {
      const here = (p: Triple) => p[0] > least && size(p) >= from && size(p) < to
      return [
        curve(
          segments
            .filter(([p]) => here(p))
            .flatMap(ends => [
              ...trace(space, ends, step).map(p => (p[0] > least ? model.to(p) : null)),
              null,
            ]),
          { color: INK, width },
        ),
        points(images.filter(here).map(model.to), { color: INK, size: dot }),
      ]
    })
  },
)

/** The orange point: the one in the first tile, which is kept in the middle. */
const first = p.step('orange point', [mirrors, view, point], ({ group }, { motion }, point) =>
  group.space.act(motion, point),
)

const line = { color: INK, width: 1.5 }
const edge = p.step('edge of the plane', [mirrors, shown], ({ group }, { window }) => {
  if (group.space.curvature >= 0) return []
  return window.y[0] < -1 ? curve(circle([0, 0], 1), line) : horizontal(0, line)
})

/** Where the orange point is drawn, if the picture has it. */
const spot = ({ model, least }: Picture, first: Triple) =>
  first[0] > least ? [model.to(first)] : []

chart.draw(
  'tiling',
  [checkerboard, lines, edge, shown, first],
  (tiles, lines, edge, shown, first) => [
    tiles,
    lines,
    edge,
    points(spot(shown, first), { color: ORANGE, size: 15 }),
  ],
)

chart.grab(point, {
  press: pointer => pointer.near(spot(shown.value, first.value), 18),
  move: pointer => pull(shown.value.model.nearest(pointer.at)),
})
chart.grab(view, {
  press: (pointer, view) => ({ at: shown.value.model.nearest(pointer.at), view }),
  move: (pointer, _, { at, view }) => {
    const { space } = mirrors.value.group
    const slide = space.translation(at, shown.value.model.nearest(pointer.at))
    return settle(mirrors.value, { ...view, motion: space.mul(slide, view.motion) })
  },
})

/** The point of the first tile that has an image at a place in the picture. */
function pull(at: Triple): Triple {
  const { space, fold } = mirrors.value.group
  return fold(space.act(space.inverse(view.value.motion), at)).point
}

// ── The same pattern on its surface in space ──

const walls = [0, 1, 2].map(() => uniform(new T.Vector3()))
const rows = [0, 1, 2].map(() => uniform(new T.Vector3()))
const curvature = uniform(-1)
const size = uniform(1)
const lift = uniform(0)
const swap = uniform(0)

/** Folds each pixel into the first tile and counts the reflections. */
const checker = Fn(() => {
  const at = positionLocal.div(size)
  const point = vec3(mix(at.z.sub(lift), float(1), curvature.abs().oneMinus()), at.x, at.y)
  const y = vec3(dot(rows[0]!, point), dot(rows[1]!, point), dot(rows[2]!, point)).toVar()
  const odd = swap.toVar()
  Loop(24, () => {
    for (const wall of walls) {
      const side = dot(wall, y)
      If(side.greaterThan(0), () => {
        y.subAssign(vec3(wall.x.mul(curvature), wall.y, wall.z).mul(side.mul(2)))
        odd.assign(odd.oneMinus())
      })
    }
  })
  return mix(new T.Color(LIGHT), new T.Color(DARK), odd)
})
const tiled = paint(LIGHT, { bothSides: true, roughness: 1 })
tiled.clearcoat = 0
tiled.colorNode = checker()

p.show('surface', [mirrors, view], ({ group }, { motion, flipped }) => {
  const { space, mirrors } = group
  mirrors.forEach((mirror, i) => walls[i]!.value.set(...mirror))
  space.inverse(motion).forEach((row, i) => rows[i]!.value.set(...row))
  const placed = stand(space)
  curvature.value = space.curvature
  size.value = placed.size
  lift.value = placed.lift
  swap.value = flipped ? 1 : 0
})

const space = await p.space({
  up: 'z',
  radius: 1.95,
  from: [2, -4, 3.4],
  floor: -1.75,
  caption: 'The same tiles, on the surface itself',
})
space.draw('surface', [mirrors], ({ group }) => {
  const { reach, place } = stand(group.space)
  return sheet(
    surface([0, reach], [0, 2 * Math.PI], (r, t) =>
      place(group.space.point([r * Math.cos(t), r * Math.sin(t)])),
    ),
    { material: tiled, samples: [97, 193] },
  )
})
space.draw('images', [mirrors, drawn, first], ({ group }, { points, segments }, first) => {
  const { reach, place } = stand(group.space)
  const near = (p: Triple) => group.space.distance(group.space.origin, p) < reach + 1e-9
  return [
    rods(
      segments
        .filter(ends => ends.every(near))
        .map(ends => trace(group.space, ends, 0.12).map(place)),
      { radius: 0.012, color: INK },
    ),
    balls(points.filter(near).map(place), { radius: 0.028, color: INK }),
    balls([first].filter(near).map(place), { radius: 0.065, color: ORANGE }),
  ]
})
space.grab(point, {
  press: pointer => pointer.near([stand(mirrors.value.group.space).place(first.value)]),
  move: (pointer, point) => {
    const spot = pointer.on('surface')?.chart
    if (!spot) return point
    const [r, t] = spot
    return pull(mirrors.value.group.space.point([r * Math.cos(t), r * Math.sin(t)]))
  },
})
