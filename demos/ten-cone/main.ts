import { add, cross, curve, scale, surface, type Triple } from 'kit/math'
import { arrows, ball, page, paint, sheet, tube } from 'kit/page'
import { carried, gapAngle, onSphere, sheetAt, slant, type Place } from './model'

const TURN = 2 * Math.PI
const DEGREE = Math.PI / 180
const degrees = (x: number) => `${x.toFixed(0)}°`

const p = page({
  title: 'A vector carried around a latitude',
  about:
    'Carried around the circle without turning, the vector comes back turned. Unroll the cone that touches the sphere there: the vectors are parallel, and the missing wedge is the turn.',
  notes: `
    <h2>Why the cone</h2>
    <p>The sphere and the cone have the same tangent planes along the circle, so parallel transport
    along it is the same on both. The cone is flat. Cut it and lay it in the plane, and parallel
    means parallel.</p>
    <h2>The angle</h2>
    <p>At latitude φ on the unit sphere the circle has length 2π cos φ and lies at distance cot φ
    from the tip of the cone. It unrolls to an arc of angle</p>
    <div class="formula">2π cos φ / cot φ = 2π sin φ.</div>
    <p>The gap is the rest of the full turn, which is also the area of the cap above the circle:</p>
    <div class="formula">2π (1 − sin φ).</div>
    <p>At 30° the cone opens to half a disk, and the vector comes back reversed.</p>`,
})

const latitude = p.slider('Latitude', { min: 25, max: 65, step: 1, value: 38, format: degrees })
const longitude = p.slider('Longitude', { min: 0, max: 360, value: 360, format: degrees })
const unroll = p.slider('Unroll the cone', { min: 0, max: 1, step: 0.01, value: 1 })
// It stops at the end of the circuit, so that the turn can be seen.
const carry = p.motion(
  'Carry the vector',
  longitude,
  [],
  (longitude, dt) => {
    const next = longitude === 360 ? 0 : Math.min(360, longitude + 60 * dt)
    if (next === 360) carry.stop()
    return next
  },
  { running: false },
)
p.readout(
  'Turn after one circuit, and gap',
  [latitude],
  latitude => `${(gapAngle(latitude * DEGREE) / DEGREE).toFixed(1)}°`,
)

const ELEVATION = 28 * DEGREE
// The flat sheet lies beside the sphere, or above it on a narrow screen.
const narrow = window.innerWidth < window.innerHeight
const tip: Triple = narrow ? [0, 0, 2.6] : [0, 3.7, 0.3]
const rest = { tilt: Math.PI / 2 - ELEVATION, tip }
const space = await p.space({
  radius: narrow ? 2.6 : 1.95,
  center: narrow ? [0, 0, 1.6] : [0, 2.15, 0.6],
  from: [Math.cos(ELEVATION), 0, Math.sin(ELEVATION)],
})

const LENGTH = 0.42
const WEDGE = 0.26
const RADIUS = 0.014
const INK = '#24303a'
const VECTOR = '#0f766e'
const FADED = '#6fb0a7'
const TURNED = '#d9481c'
const paper = paint('#efc877', { bothSides: true, roughness: 0.9 })
const glass = paint('#efc877', { bothSides: true, opacity: 0.25 })
const wedgePaint = paint(TURNED, { bothSides: true })

const cone = p.step('cone', [latitude, unroll], (latitude, unroll) =>
  sheetAt(latitude * DEGREE, unroll, rest),
)

/** The point lifted off the surface, so that what lies on it is not half buried. */
const above = ({ point, east, north }: Place, height: number) =>
  add(point, scale(height, cross(east, north)))

/** The carried vector at every 30 degrees so far, and boldly where it is now. */
function vectors(at: (longitude: number) => Place, latitude: number, longitude: number) {
  const arrow = (way: number) => {
    const place = at(way)
    return [above(place, 0.02), scale(LENGTH, carried(place, latitude, way))] as const
  }
  const passed = Array.from(
    { length: Math.ceil(longitude / (30 * DEGREE)) },
    (_, k) => 30 * DEGREE * k,
  )
  return [
    arrows(passed.map(arrow), { radius: RADIUS, color: FADED }),
    arrows([arrow(longitude)], { radius: 0.02, color: VECTOR }),
    ball(at(longitude).point, { radius: 0.045, color: VECTOR }),
  ]
}

/** The angle from north, to the left, that the vector has turned after the whole circuit. */
function turnWedge(place: Place, latitude: number) {
  const center = above(place, 0.015)
  const spoke = (r: number, a: number) =>
    add(center, add(scale(r * Math.cos(a), place.north), scale(-r * Math.sin(a), place.east)))
  return sheet(surface([0, WEDGE], [0, gapAngle(latitude)], spoke), {
    material: wedgePaint,
    samples: [2, 65],
  })
}

space.draw('sphere', [], () =>
  sheet(
    surface([0, TURN], [-Math.PI / 2, Math.PI / 2], (u, v) => onSphere(v, u).point),
    { color: '#c3d3de' },
  ),
)
space.draw('circle', [latitude], latitude =>
  tube(
    curve([0, TURN], t => onSphere(latitude * DEGREE, t).point),
    {
      radius: RADIUS,
      color: INK,
      closed: true,
    },
  ),
)
space.draw('vector on the sphere', [latitude, longitude], (latitude, longitude) => {
  const phi = latitude * DEGREE
  return [
    vectors(way => onSphere(phi, way), phi, longitude * DEGREE),
    longitude === 360 ? turnWedge(onSphere(phi, 0), phi) : null,
  ]
})

const rim = (latitude: number) => slant(latitude * DEGREE) + 0.25
space.draw('touching cone', [latitude, unroll], (latitude, unroll) => {
  if (unroll === 0) return null
  const { at } = sheetAt(latitude * DEGREE, 0, rest)
  return sheet(
    surface([1e-3, rim(latitude)], [0, TURN], (rho, way) => at(rho, way).point),
    {
      material: glass,
    },
  )
})
space.draw('cone', [latitude, cone], (latitude, cone) =>
  sheet(
    surface([1e-3, rim(latitude)], [0, TURN], (rho, way) => cone.at(rho, way).point),
    {
      material: paper,
    },
  ),
)
space.draw('circle on the cone', [latitude, cone], (latitude, cone) =>
  tube(
    curve([0, TURN], way => cone.at(slant(latitude * DEGREE), way).point),
    {
      radius: RADIUS,
      color: INK,
    },
  ),
)
space.draw('vector on the cone', [latitude, longitude, cone], (latitude, longitude, cone) => {
  const phi = latitude * DEGREE
  const at = (way: number) => cone.at(slant(phi), way)
  return [vectors(at, phi, longitude * DEGREE), longitude === 360 ? turnWedge(at(TURN), phi) : null]
})
space.draw('gap', [cone], cone =>
  cone.end - TURN < 1e-6
    ? null
    : sheet(
        surface([1e-3, WEDGE], [TURN, cone.end], (rho, way) => cone.at(rho, way).point),
        {
          material: wedgePaint,
          samples: [2, 65],
        },
      ),
)

// The vector can be carried by hand, on the sphere or on the sheet.
space.grab(longitude, {
  press: pointer => {
    const phi = latitude.value * DEGREE
    const way = longitude.value * DEGREE
    return pointer.near([onSphere(phi, way).point, cone.value.at(slant(phi), way).point], 20)
  },
  move: (pointer, present, which) => {
    const place =
      which === 0 ? pointer.onPlane([0, 0, 1], [0, 0, Math.sin(latitude.value * DEGREE)]) : null
    const way = place ? Math.atan2(place[1], place[0]) : pointer.on('cone')?.chart?.[1]
    if (way === undefined) return present
    return withoutJump((way / DEGREE + 360) % 360, present)
  },
})

/** Past the end of the circuit the vector waits there, rather than starting again. */
function withoutJump(next: number, present: number) {
  if (Math.abs(next - present) <= 180) return next
  return present > 180 ? 360 : 0
}
