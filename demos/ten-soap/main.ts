import { axes, curve, label, points } from 'kit/figure'
import { curve as path, surface, type Triple } from 'kit/math'
import { page, paint, rods, sheet, tube } from 'kit/page'
import { float, mix, normalView, positionViewDirection } from 'three-study/tsl'
import type { Ray } from 'three-study/webgpu'
import {
  area,
  areaOf,
  catenoid,
  catenoids,
  dip,
  diskArea,
  distanceOf,
  equalS,
  isOpen,
  lastDistance,
  lastS,
  pull,
  revolve,
  settle,
  type Profile,
} from './model.ts'

const start = 1

const p = page({
  title: 'A soap film between two rings',
  about: 'Pull the rings apart, in space or by the point on the chart, until the film breaks.',
})

const distance = p.slider('Distance', { min: 0.1, max: 1.6, step: 0.005, value: start })
const film = p.state('Film', [distance], () => dip(start), {
  carry: (film, [distance], [before]) => pull(film, distance, before),
})
p.motion('motion of the film', film, [distance], (film, dt, distance) =>
  settle(film, distance, 0.7 * dt),
)
p.button('Dip the rings again', () => {
  const next = distance.value > lastDistance ? start : distance.value
  distance.set(next)
  film.set(dip(next))
})
p.readout('Area of the film', [film], film => area(film.profile).toFixed(3))
p.readout('Radius of the neck', [film], film =>
  isOpen(film.profile) ? film.profile[0]![1].toFixed(3) : null,
)

const blue = '#2f7fb5'
const red = '#d9481c'

// Clear where the film faces the eye and denser where it turns away.
const soap = paint(blue, { opacity: 0.5, roughness: 0.15, bothSides: true })
const turned = float(1).sub(normalView.dot(positionViewDirection).abs())
soap.opacityNode = mix(0.3, 0.95, turned.pow(2))

const turn = [0, 2 * Math.PI] as const
const samples: [number, number] = [129, 129]

const drawFilm = (profile: Profile) =>
  isOpen(profile)
    ? sheet(surface([-1, 1], turn, revolve(profile)), { material: soap, samples })
    : ([1, -1] as const).map(side =>
        sheet(surface([0, 1], turn, revolve(profile, side)), { material: soap, samples }),
      )

/** The unstable catenoid is no film one could see, so it is a cage of lines. */
function drawCage(profile: Profile) {
  const at = revolve(profile)
  const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n)
  const meridians = upTo(16)
    .slice(1)
    .map(a => upTo(96).map(t => at(2 * t - 1, a * turn[1])))
  const neck = upTo(96).map(a => at(0, a * turn[1]))
  return rods([...meridians, neck], { radius: 0.006, color: red })
}

const ring = (x: number) =>
  tube(
    path(turn, (angle): Triple => [x, Math.cos(angle), Math.sin(angle)]),
    { radius: 0.028, color: '#3b3f46', closed: true, segments: 200 },
  )

const space = await p.space({ radius: 1.35, from: [0.34, -1, 0.24] })
space.draw('left ring', [distance], d => ring(-d / 2))
space.draw('right ring', [distance], d => ring(d / 2))
space.draw('film', [film], film => drawFilm(film.profile))
space.draw('unstable catenoid', [distance, film], (d, film) => {
  const both = catenoids(d)
  return both && film.form === 'catenoid' ? drawCage(catenoid(both.unstable)) : null
})

/** How far along the x-direction from a point one comes nearest to a ray. */
function slide({ origin, direction }: Ray, [x, y, z]: Triple) {
  const aside = direction.y * (y - origin.y) + direction.z * (z - origin.z)
  return origin.x - x + (direction.x * aside) / (1 - direction.x ** 2)
}

const aroundRing = (x: number) =>
  Array.from({ length: 60 }, (_, i): Triple => {
    const angle = (i * Math.PI) / 30
    return [x, Math.cos(angle), Math.sin(angle)]
  })

space.grab(distance, {
  press: (pointer, distance) => {
    const spots = [...aroundRing(-distance / 2), ...aroundRing(distance / 2)]
    const index = pointer.near(spots)
    if (index === null) return null
    const spot = spots[index]!
    return { distance, spot, side: Math.sign(spot[0]), offset: slide(pointer.ray, spot) }
  },
  move: (pointer, _, grip) =>
    grip.distance + 2 * grip.side * (slide(pointer.ray, grip.spot) - grip.offset),
})

const balance = (s: number) => [distanceOf(s), areaOf(s)] as const
const stable = path([0, lastS], balance)
const unstable = path([lastS, 12], balance)

const chartEnd = 1.7
const gray = '#6b7078'
const xTicks = [0, 0.5, distanceOf(equalS), lastDistance].map(
  d => [d, d ? d.toFixed(d === 0.5 ? 1 : 3) : '0'] as const,
)

const chart = p.chart({ x: [0, chartEnd], y: [0, 8.6], share: 1.4 })
chart.draw('chart', [distance, film], (d, film) => {
  const both = catenoids(d)
  return [
    [equalS, lastS].map(s =>
      curve([[distanceOf(s), 0], balance(s)], { role: 'muted', dash: [3, 4] }),
    ),
    axes({ x: 'distance', y: 'area', xTicks }),
    curve(
      [
        [0, diskArea],
        [chartEnd, diskArea],
      ],
      { color: gray },
    ),
    curve(unstable, { color: red, dash: [6, 4] }),
    curve(stable, { color: blue, width: 3 }),
    points([balance(equalS), balance(lastS)], { color: gray }),
    label('two disks, 2π', [0.03, diskArea], { side: 'se' }),
    label('unstable catenoid', [0.45, areaOf(catenoids(0.45)!.unstable)], {
      side: 'n',
      color: red,
    }),
    label('stable catenoid', [0.4, areaOf(catenoids(0.4)!.stable)], { side: 'se', color: blue }),
    label('disks become better', [distanceOf(equalS), 0.9], { side: 'w' }),
    label('film must break', balance(lastS), { side: 'nw' }),
    both && film.form === 'catenoid'
      ? points([balance(both.unstable)], { color: red, size: 8 })
      : [],
    points([[d, area(film.profile)]], { color: blue, size: 14 }),
  ]
})
chart.grab(distance, {
  press: pointer => pointer.near([[distance.value, area(film.value.profile)]]),
  move: pointer => pointer.at[0],
})
