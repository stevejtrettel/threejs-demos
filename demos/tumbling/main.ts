import { curve, distance, normalize, scale, type Triple } from 'kit/math'
import { arrows, ball, balls, boxes, page, rods, tube, turned, type Mark } from 'kit/page'
import {
  bodies,
  fromPicture,
  near,
  orbit,
  portrait,
  spins,
  thrown,
  toPicture,
  turnFor,
  type BodyName,
  type Part,
} from './model'

const p = page({
  title: 'Tumbling',
  about:
    'Spun about its middle axis, a free body flips over and over. Drag on the sphere to throw it another way.',
  notes: `
    <p>Nothing touches the body, so its angular momentum L stays fixed in space. That is the arrow.
    Seen from the turning body L moves, by Euler’s equations</p>
    <div class="formula">dL/dt = L × Ω, &nbsp; Ωᵢ = Lᵢ / Iᵢ</div>
    <p>The length of L does not change, so it stays on a sphere. The energy ½ Σ Lᵢ²/Iᵢ does not
    change either, so it follows one of the curves drawn there.</p>
    <h2>Three axes</h2>
    <p>To the right is the axis with the least moment of inertia, and upward the one with the
    most. Around both the curves are small loops: a spin there stays a spin. At the middle axis
    two circles cross. Start near it and L travels to the opposite point and back, and each time
    the body turns over.</p>
    <p>The moments are those of the solids that are drawn.</p>`,
})

const name = p.choice('Body', Object.keys(bodies) as BodyName[])
const body = p.step('body', [name], name => bodies[name])
/** Where the angular momentum starts, in the picture. */
const start = p.state('start', [], (): Triple => near('Middle'))
p.choice('Spin about the axis with moment', spins, {
  of: start,
  read: start => spins.find(spin => distance(near(spin), start) < 1e-9) ?? null,
  write: (_, spin) => near(spin),
})
const spin = p.state('spin', [body, start], (body, start) => thrown(body, fromPicture(body, start)))
p.motion('Tumble', spin, [body], (spin, dt, body) => turnFor(body, spin, dt))
p.readout('Moments', [body], ({ inertia, order }) =>
  order.map(i => (inertia[i]! / inertia[order[0]]!).toFixed(2)).join(' : '),
)

// The body, in space
const space = await p.space({ radius: 1.02, from: [0.6, -5.4, 1.3], share: 3 })

const drawn = p.step('parts', [body], ({ parts }) => [
  ...solids(
    parts.filter(part => !part.trim),
    'body',
  ),
  ...solids(
    parts.filter(part => part.trim),
    'surface',
  ),
])
/** Rods of one radius are drawn together, for a racket has a hundred of them. */
function solids(parts: readonly Part[], role: 'body' | 'surface'): Mark[] {
  const radii = new Set(parts.flatMap(part => ('rod' in part ? [part.radius] : [])))
  return [
    ...[...radii].map(radius => {
      const alike = parts.flatMap(part =>
        'rod' in part && part.radius === radius ? [part.rod] : [],
      )
      return rods(alike, { radius, role })
    }),
    ...parts.flatMap(part =>
      'ball' in part ? [ball(part.ball, { radius: part.radius, role })] : [],
    ),
    boxes(
      parts.flatMap(part => ('box' in part ? [part.box] : [])),
      { role },
    ),
  ]
}
space.draw('body', [drawn, spin], (drawn, { R }) => drawn.map(mark => turned(mark, R)))
space.draw('angular momentum', [], () =>
  arrows(
    [
      [
        [0, 0, -1.25],
        [0, 0, 2.5],
      ],
    ],
    { radius: 0.009, role: 'accent' },
  ),
)

// Its angular momentum, seen from the body
const sphere = await p.space({
  radius: 0.9,
  from: [1.55, -3.7, 1.35],
  share: 2,
  caption: 'Angular momentum, seen from the body',
})
const loop = (at: (t: number) => Triple) => curve([0, 1], t => scale(1.004, at(t)))
sphere.draw('sphere', [], () => ball([0, 0, 0], { radius: 1, role: 'surface', veil: true }))
sphere.draw('portrait', [body], body => {
  const { curves, separating } = portrait(body)
  return [
    curves.map(c => tube(loop(c), { radius: 0.005, role: 'muted', closed: true })),
    separating.map(c => tube(loop(c), { radius: 0.009, role: 'outline', closed: true })),
    balls(
      [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 0, 1],
        [0, 0, -1],
      ],
      { radius: 0.028 },
    ),
  ]
})
sphere.draw('orbit', [body, start], (body, start) =>
  tube(loop(orbit(body, start)), { radius: 0.017, role: 'accent', closed: true, segments: 400 }),
)
sphere.draw('now', [body, spin], (body, { L }) =>
  ball(normalize(toPicture(body, L)), { radius: 0.05, role: 'accent' }),
)
sphere.grab(start, {
  press: pointer => (pointer.hit?.name === 'sphere' ? true : null),
  move: pointer => pointer.onSphere([0, 0, 0], 1),
})
