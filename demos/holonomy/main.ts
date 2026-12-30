import { add, cross, curve, scale, surface, type Pair, type Triple } from 'kit/math'
import { arrows, look, page, paint, palette, sheet, tube } from 'kit/page'
import {
  carry,
  curvatureInside,
  grounds,
  moved,
  pathOf,
  windings,
  within,
  type GroundName,
  type Loop,
} from './model'
import { lights, paintSurface, place, shapeOf, styles, unplace } from './surface'

const p = page({
  title: 'Holonomy',
  about:
    'Carry an arrow around a loop without turning it. It comes back turned by the curvature inside.',
  notes: `
    <p>At each step the arrow moves to the nearby tangent plane without turning in it. This is
    parallel transport. After a closed loop it points in another direction, and the angle does
    not depend on the arrow. Gauss and Bonnet found what it is:</p>
    <div class="formula">turn = ∫ K dA</div>
    <p>the total Gaussian curvature inside the loop. Red is where K is positive, on hills and in
    hollows. Blue is where it is negative, on saddles. A loop around equal amounts of both
    brings the arrow back as it was.</p>
    <p>On the unit sphere K is 1, so the turn is the area inside.</p>
    <h2>Try</h2>
    <p>Drag the loop, or draw another anywhere on the surface. Drag beside the surface to turn the
    view. A loop shaped like an eight goes around its halves in opposite directions, and their
    curvatures subtract.</p>
    <p>The two numbers are worked out separately: one by carrying the arrow, the other by adding
    up curvature.</p>`,
})

const name = p.choice('Surface', Object.keys(grounds) as GroundName[])
const loop = p.state('loop', [name], (name): Loop => grounds[name].start)
const path = p.step('path', [name, loop], (name, loop) => pathOf(loop, grounds[name]))
const journey = p.step('journey', [name, path], (name, path) => carry(grounds[name], path))
const along = p.slider('Along the loop', {
  min: 0,
  max: 1,
  value: 0,
  format: t => `${Math.round(100 * t)}%`,
})
const ride = p.motion('Carry the arrow', along, [], (t, dt) => {
  if (t >= 1) return 0
  const next = Math.min(1, t + dt / 6)
  if (next === 1) ride.stop()
  return next
})

const degrees = (angle: number) =>
  `${((180 * angle) / Math.PI)
    .toFixed(1)
    .replace(/^-0\.0$/, '0.0')
    .replace('-', '−')}°`
p.readout('Turn', [journey], ({ turn }) => degrees(turn))
p.readout('∫ K dA', [name, path], (name, path) => degrees(curvatureInside(grounds[name], path)))
const style = p.choice('Style', styles)

const space = await p.space({ radius: 2.85, from: [0.5, -4, 3.5], floor: -1.2 })
const surfacePaint = paintSurface()
p.show('curvature', [name], surfacePaint.show)
p.show('inside', [name, path], (name, path) =>
  surfacePaint.fill(
    name,
    Array.from({ length: 400 }, (_, i) => path.at(i / 400).point),
  ),
)
p.show('light', [style], lights(space.scene))

space.draw('surface', [name, style], (name, style) =>
  sheet(shapeOf(name), { material: surfacePaint.materials[style], samples: [121, 241] }),
)

const dark = look === 'dark'
const INK = palette.ink
const GOLD = dark ? '#e3b04b' : '#d99a1c'
const GHOST = dark ? '#8d8a84' : '#8b8780'
const LENGTH = 0.62
const matte = paint(INK, { roughness: 0.85 })
matte.clearcoat = 0

/** A point a little above the surface, as it is drawn. */
const above = (
  name: GroundName,
  { point, normal }: { point: Triple; normal: Triple },
  by: number,
) => add(place(name, point), scale(by, normal))

space.draw('loop', [name, journey], (name, { at }) =>
  tube(
    curve([0, 1], t => above(name, at(t), 0.012)),
    { radius: 0.024, material: matte, closed: true, segments: 480 },
  ),
)

const SPACES = 30
space.draw('arrow', [name, journey, along], (name, { at }, along) => {
  const arrow = (t: number) => [above(name, at(t), 0.035), at(t).arrow] as const
  const left = Array.from({ length: SPACES - 1 }, (_, i) => (i + 1) / SPACES).filter(t => t < along)
  return [
    arrows(left.map(arrow), { radius: 0.017, length: 0.72 * LENGTH, color: GHOST }),
    arrows([arrow(0)], { radius: 0.03, length: LENGTH, color: GOLD }),
    arrows([arrow(along)], { radius: 0.03, length: 1.05 * LENGTH, color: INK }),
  ]
})

// The angle between the arrow as it left and as it came back.
const wedge = paint(GOLD, { opacity: 0.6, bothSides: true })
space.draw('angle', [name, journey, along], (name, { at, turn }, along) => {
  if (along < 1 || Math.abs(turn) < 0.01) return null
  const start = at(0)
  const middle = above(name, start, 0.035)
  const side = cross(start.normal, start.arrow)
  return sheet(
    surface([0.01, 1], [0, 1], (s, t) => {
      const angle = t * turn
      // More than a full turn winds outward, so that it can be counted.
      const r = s * LENGTH * (0.9 + 0.03 * Math.abs(angle))
      return add(
        middle,
        add(scale(r * Math.cos(angle), start.arrow), scale(r * Math.sin(angle), side)),
      )
    }),
    { material: wedge, samples: [2, 97] },
  )
})

const GAP = 0.14
type Grip = { from: Pair; loop: Loop } | { drawn: Pair[] }
space.grab(loop, {
  press(pointer): Grip | null {
    const spot = pointer.on('surface')
    if (!spot) return null
    const from = grounds[name.value].coordinates(unplace(name.value, spot.point))
    return windings(path.value, from) ? { from, loop: loop.value } : { drawn: [] }
  },
  move(pointer, present, grip) {
    const spot = pointer.on('surface')
    if (!spot) return present
    const ground = grounds[name.value]
    const at = ground.coordinates(unplace(name.value, spot.point))
    if ('from' in grip)
      return moved(grip.loop, [at[0] - grip.from[0], at[1] - grip.from[1]], ground.room)
    const { drawn } = grip
    const last = drawn[drawn.length - 1]
    const next = within(at, ground.room)
    if (!last) drawn.push(next)
    else if (Math.hypot(next[0] - last[0], next[1] - last[1]) > GAP) {
      // Go most of the way, which takes the tremble out of a hand.
      drawn.push([0.3 * last[0] + 0.7 * next[0], 0.3 * last[1] + 0.7 * next[1]])
    } else return present
    return drawn.length < 4 ? { center: drawn[0]!, radius: 0.06 } : { points: [...drawn] }
  },
})
