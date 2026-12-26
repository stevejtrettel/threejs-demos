import { axes, graph, points, vertical, type Pair } from 'kit/figure'
import { curve } from 'kit/math'
import { page, paint, sheet, tube } from 'kit/page'
import {
  curvature,
  ends,
  knots,
  narrowest,
  profiles,
  revolve,
  spline,
  travel,
  volume,
  type Level,
  type Name,
} from './model.ts'

const p = page({
  title: 'A surface of revolution',
  about: 'Drag the five points of the profile, or the circle on the surface.',
  notes: `
    <h2>Turning a curve</h2>
    <p>The profile r(z) is the natural cubic spline through five points. Turned about the z axis it encloses the volume</p>
    <div class="formula">V = π ∫ r(z)² dz</div>
    <p>and at height z the surface has Gaussian curvature</p>
    <div class="formula">K = −r″ / (r (1 + r′²)²).</div>
    <p>So K is positive where the profile bends toward the axis, and negative where it bends away.</p>`,
})

const names = Object.keys(profiles) as Name[]
const radii = p.state('radii', [], (): readonly number[] => profiles.Vase)
const level = p.state('level', [], (): Level => ({ z: 0.5, direction: 1 }))

p.choice('Start from', names, {
  of: radii,
  read: radii => names.find(name => profiles[name].every((r, i) => r === radii[i])) ?? null,
  write: (_, name) => profiles[name],
})
p.slider('Height z', {
  of: level,
  read: level => level.z,
  write: (level, z) => ({ ...level, z }),
  min: ends[0],
  max: ends[1],
})
p.motion('Move the circle', level, [], (level, dt) => travel(level, 0.6 * dt), { running: false })

const profile = p.step('profile', [radii], radii => {
  const profile = spline(radii)
  const { z, r } = narrowest(profile)
  if (r <= 0)
    throw new RangeError(
      `the radius must stay positive, but it is ${r.toFixed(2)} at z = ${z.toFixed(2)}`,
    )
  return profile
})
p.readout('Volume', [profile], profile => volume(profile).toFixed(3))
p.readout('Gaussian curvature', [profile, level], (profile, { z }) =>
  curvature(profile, z).toFixed(3),
)

const clay = paint('#c98d62', { bothSides: true })
const space = await p.space({ up: 'z', radius: 2.7, from: [3, -4, 2] })
space.draw('surface', [profile], profile => sheet(revolve(profile), { material: clay }))
space.draw('circle', [profile, level], (profile, { z }) => {
  const r = profile.r(z)
  return tube(
    curve([0, 2 * Math.PI], t => [r * Math.cos(t), r * Math.sin(t), z]),
    { radius: 0.035, color: '#1f5fa8', closed: true },
  )
})

// The grip is how far the circle lies above the point that was touched.
space.grab(level, {
  press: (pointer, { z }) => {
    const touched = pointer.hit?.point[2]
    return touched !== undefined && Math.abs(z - touched) < 0.15 ? z - touched : null
  },
  move: (pointer, level, offset) => {
    const spot = pointer.on('surface')
    if (!spot) return level
    return { ...level, z: Math.min(Math.max(spot.point[2] + offset, ends[0]), ends[1]) }
  },
})

const chart = p.chart({ x: [-2.3, 2.3], y: [-0.5, 2.5], caption: 'The profile r(z)' })
const corners = (radii: readonly number[]) => knots.map((z, i): Pair => [z, radii[i]!])
chart.draw('graph', [radii, profile, level], (radii, { r }, { z }) => [
  axes({ x: 'z', y: 'r' }),
  vertical(z, { role: 'muted' }),
  graph(r, { from: ends[0], to: ends[1] }),
  points(corners(radii), { size: 11 }),
  points([[z, r(z)]], { role: 'accent', size: 9 }),
])
chart.grab(radii, {
  press: (pointer, radii) => {
    const index = pointer.near(corners(radii))
    return index === null ? null : { index, offset: radii[index]! - pointer.at[1] }
  },
  move: (pointer, radii, { index, offset }) =>
    radii.map((r, i) => (i === index ? pointer.at[1] + offset : r)),
})
