import { add, circle, scale, type Pair, type Triple } from 'kit/math'
import { conformal } from 'kit/math/spaces'
import { curve, label, points, region, type Drawing } from 'kit/figure'
import { balls, page, palette, rods, sheet } from 'kit/page'
import {
  angles,
  area,
  carried,
  curvatureAt,
  equilateral,
  MOST,
  phaseOf,
  plane,
  sides,
  standing,
  vectorTo,
  type Corners,
  type Triangle,
} from './model'
import { paintSurface, RAYS, RING, sheetOf, tint } from './surface'

const p = page({
  title: 'Curvature as a slider',
  about:
    'One geometry, from hyperbolic through flat to spherical. The sides of the triangle keep their lengths, so its angles have to change. Drag its corners.',
  notes: `
    <p>For each number K there is one plane in which every place and every direction looks the
    same. It is the hyperbolic plane for K < 0, the flat plane for K = 0 and a sphere of radius
    1/√K for K > 0.</p>
    <h2>The triangle</h2>
    <p>Think of three rods, hinged at the corners. In each geometry they fit together in one way.
    The angles add up to 180° only when K = 0. In general</p>
    <div class="formula">α + β + γ − π = K · area</div>
    <p>with the angles in radians. Both sides are worked out separately here: the angles at the
    corners, and the area by adding up around the edge.</p>
    <p>On a sphere the three sides cannot be longer together than one great circle.</p>
    <h2>The two pictures</h2>
    <p>The circles are 0.4 apart, measured in the geometry. The map shows true angles, and small
    things near its middle at their true size. For K < 0 the whole plane lies in a disk of radius
    2/√−K. For K > 0 it is the stereographic picture of a sphere.</p>
    <p>The sphere has its true lengths. No surface in space can do this for the whole hyperbolic
    plane. The bowl does, if a step upward is counted negatively, as time is in relativity.</p>`,
})

const phase = p.state('phase', [], () => phaseOf(-1))
p.slider('K', {
  of: phase,
  read: curvatureAt,
  write: (_, K) => phaseOf(K),
  min: -MOST,
  max: MOST,
  step: 0.01,
  format: K =>
    K.toFixed(2)
      .replace(/^-0\.00$/, '0.00')
      .replace('-', '−'),
})
const swing = p.motion('Swing', phase, [], (phase, dt) => phase + 0.32 * dt)
for (const [name, K] of [
  ['Hyperbolic', -1],
  ['Flat', 0],
  ['Sphere', 1],
] as const)
  p.button(name, () => {
    swing.stop()
    phase.set(phaseOf(K))
  })

const X = p.step('geometry', [phase], phase => plane(curvatureAt(phase)))
const triangle = p.state('rods', [], (): Triangle => equilateral)
const corners = p.step('triangle', [triangle, X], carried)
const corner = p.step('angles', [X, corners], angles)
const degrees = (angle: number) => `${((180 * angle) / Math.PI).toFixed(1).replace('-', '−')}°`
const sum = (angles: Triple) => angles[0] + angles[1] + angles[2]
p.readout('Angles', [corner], corner => degrees(sum(corner)))
p.readout('Over 180°', [corner], corner => degrees(sum(corner) - Math.PI))
p.readout('K · area', [X, corners], (X, corners) => degrees(X.curvature * area(X, corners)))

/** The triangle after one corner was moved. */
function movedTo(X: ReturnType<typeof plane>, corners: Corners, i: number, to: Triple): Triangle {
  const next = corners.map((corner, k) => vectorTo(X, k === i ? to : corner))
  return { curvature: X.curvature, corners: next as unknown as Triangle['corners'] }
}

// The surface

const space = await p.space({
  radius: 1.85,
  // From the side that is below in the map, so that both pictures point the same way.
  from: [0, -4, 3.3],
  caption: 'The plane as a surface',
  share: 1.2,
})
const painted = paintSurface()
p.show('colors', [X, corners], painted.show)
space.draw('surface', [X], X =>
  sheet(sheetOf(X), { material: painted.material, samples: [73, 145] }),
)
const lifted = (X: ReturnType<typeof plane>) => {
  const { to, outward, reach } = standing(X)
  // Nothing beyond the rim, where there is no surface to lie on.
  return (p: Triple) =>
    X.distance(X.origin, p) > reach ? null : add(to(p), scale(0.012, outward(p)))
}
space.draw('sides', [X, corners], (X, corners) =>
  rods(
    sides(X, corners).map(side => side.map(lifted(X))),
    { radius: 0.026, role: 'accent' },
  ),
)
space.draw('corners', [X, corners], (X, corners) =>
  balls(corners.map(lifted(X)), { radius: 0.075, role: 'accent' }),
)
space.grab(triangle, {
  press(pointer) {
    const shown = corners.value.map(lifted(X.value))
    const i = pointer.near(
      shown.filter(p => p !== null),
      18,
    )
    return i === null ? null : shown.indexOf(shown.filter(p => p !== null)[i]!)
  },
  move(pointer, triangle, i) {
    const spot = pointer.on('surface')?.chart
    if (!spot) return triangle
    const [r, angle] = spot
    const to = X.value.point([r * Math.cos(angle), r * Math.sin(angle)])
    return movedTo(X.value, corners.value, i, to)
  },
})

// The map

const HALF = 2.3
const map = p.chart({
  x: [-HALF, HALF],
  y: [-HALF, HALF],
  equal: true,
  zoom: false,
  caption: 'The same plane as a map',
})
map.draw('map', [X, corners, corner], (X, corners, angles): Drawing => {
  const { to } = conformal(X)
  const K = X.curvature
  const edge = K < 0 ? 2 / Math.sqrt(-K) : Infinity
  const strength = tint(K)
  const outline = sides(X, corners).flatMap(side => side.slice(0, -1).map(to))
  // On a sphere the circles stop before the opposite point. In the disk they crowd at the edge.
  const farthest = K > 0 ? Math.PI / Math.sqrt(K) : Infinity
  const radii: number[] = []
  for (let d = RING, before = 0; d < farthest; d += RING) {
    const [r] = to(X.point([d, 0]))
    if (r > 2 * HALF || r - before < 0.03) break
    radii.push(r)
    before = r
  }
  const far = Math.min(edge, 2 * HALF)
  const rays = Array.from({ length: RAYS }, (_, i): Pair[] => {
    const angle = (2 * Math.PI * i) / RAYS
    return [
      [0, 0],
      [far * Math.cos(angle), far * Math.sin(angle)],
    ]
  })
  const ground = circleAt(far)
  return [
    region(ground, {
      color: strength > 0 ? palette.plus : palette.minus,
      fill: 0.22 * Math.abs(strength),
    }),
    curve(rays, { role: 'muted', opacity: 0.35 }),
    radii.map(r => curve(circleAt(r), { role: 'muted', opacity: 0.5 })),
    edge < 2 * HALF ? curve(circleAt(edge), { role: 'outline', width: 1.5 }) : [],
    region(outline, { role: 'accent', fill: 0.3, outline: true }),
    points(corners.map(to), { role: 'accent', size: 13 }),
    corners.map((p, i) => label(degrees(angles[i]!), to(p))),
  ]
})
function circleAt(radius: number): Pair[] {
  const round = circle([0, 0], radius)
  return Array.from({ length: 145 }, (_, i) => round.evaluate((2 * Math.PI * i) / 144))
}
map.grab(triangle, {
  press: pointer => pointer.near(corners.value.map(conformal(X.value).to), 18),
  move: ({ at }, _, i) =>
    movedTo(X.value, corners.value, i, conformal(X.value).nearest([at[0], at[1]])),
})
