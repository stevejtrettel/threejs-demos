// The curve w² = (z − a)(z − b)(z − c): its values followed along paths, and its surface as a mesh.
// Every function is given the branch points, the list [a, b, c].
import { complex, sqrt, type Complex } from 'kit/math/complex'
import { triangleMesh } from 'kit/mesh-fields'
import { extend, type Trail } from 'kit/paths'

export type Plane = readonly [number, number]
/** A point (z, w) of the curve, as [Re z, Im z, Re w, Im w]. The other value there is −w. */
export type Lift = readonly [number, number, number, number]
export type Roots = readonly Plane[]

export const RADIUS = 1.8

export const distance = (p: Plane, q: Plane) => Math.hypot(p[0] - q[0], p[1] - q[1])
export const over = ([x, y]: Lift): Plane => [x, y]
export const other = ([x, y, u, v]: Lift): Lift => [x, y, -u, -v]

export const cubic = (roots: Roots, [x, y]: Plane) =>
  roots.reduce((product, [p, q]) => product.mul(complex(x - p, y - q)), complex(1))

export function liftOf(z: Plane, w: Complex): Lift {
  return [z[0], z[1], w.re, w.im]
}

export const principal = (roots: Roots, z: Plane) => liftOf(z, sqrt(cubic(roots, z)))

/** Carry w along the straight way from its point to z. On a straight way that misses a root, z − a
 * turns by less than half a turn, so the principal root of each ratio is the continuous one.
 * The roots may move at the same time, each on a straight way of its own. */
export function follow(from: Lift, z: Plane, roots: Roots, rootsBefore = roots): Lift {
  const carried = roots.reduce(
    (w, root, k) => {
      const before = rootsBefore[k]!
      const start = complex(from[0] - before[0], from[1] - before[1])
      return w.mul(sqrt(complex(z[0] - root[0], z[1] - root[1]).div(start)))
    },
    complex(from[2], from[3]),
  )
  // The exact root nearest to it, so that rounding does not pile up over a long path.
  const [, , u, v] = principal(roots, z)
  const same = u * carried.re + v * carried.im >= 0
  return same ? [z[0], z[1], u, v] : [z[0], z[1], -u, -v]
}

/** A path of z, lifted to the curve. The trail holds one of its two lifts. */
export interface Path {
  readonly start: Lift
  readonly now: Lift
  readonly trail: Trail<Lift>
  /** Turns of z around each root since the start. */
  readonly turns: readonly number[]
}

export const pathAt = (lift: Lift): Path => ({
  start: lift,
  now: lift,
  trail: [lift],
  turns: [0, 0, 0],
})

export function moveTo(path: Path, z: Plane, roots: Roots): Path {
  const { start, now, trail, turns } = path
  const next = follow(now, z, roots)
  return {
    start,
    now: next,
    trail: extend(trail, next, { gap: 0.03, along: broken(trail.at(-1)!, now, z, roots) }),
    turns: turns.map((sum, k) => sum + turnsBetween(over(now), z, roots[k]!)),
  }
}

/** From the end of the trail to z by way of the present point, which may have gone on a little. The
 * short cut could pass a root on its other side. */
function broken(last: Lift, now: Lift, z: Plane, roots: Roots) {
  const lag = distance(over(last), over(now))
  const corner = lag / (lag + distance(over(now), z) || 1)
  return (t: number) =>
    t < corner
      ? follow(last, between(over(last), over(now), t / corner), roots)
      : follow(now, between(over(now), z, corner < 1 ? (t - corner) / (1 - corner) : 1), roots)
}

const between = (p: Plane, q: Plane, t: number): Plane => [
  p[0] + t * (q[0] - p[0]),
  p[1] + t * (q[1] - p[1]),
]

function turnsBetween(from: Plane, to: Plane, center: Plane) {
  const [x, y] = [from[0] - center[0], from[1] - center[1]]
  const [u, v] = [to[0] - center[0], to[1] - center[1]]
  return Math.atan2(x * v - y * u, x * u + y * v) / (2 * Math.PI)
}

/** After a closed path, whether the two values have changed places. null while it is open. */
export function exchanged({ start, now }: Path) {
  if (distance(over(start), over(now)) > 1e-9) return null
  return start[2] * now[2] + start[3] * now[3] < 0
}

/** A loop from z once around one root and no other, in the shape of a drop with its tip at z. */
export interface Loop {
  readonly root: Plane
  readonly tip: Plane
  /** Its distance from the root on the far side. */
  readonly radius: number
  /** The larger, the narrower the neck. */
  readonly sharpness: number
}

export function loopAround(roots: Roots, k: number, tip: Plane): Loop {
  const root = roots[k]!
  const others = roots.filter((_, j) => j !== k)
  const nearest = Math.min(...others.map(q => distance(q, root)))
  const radius = Math.min(0.34, nearest / 2, distance(root, tip))
  const loop = (sharpness: number): Loop => ({ root, tip, radius, sharpness })
  const outside = (loop: Loop) =>
    others.every(q => {
      const angle = turnsBetween(tip, q, root) * 2 * Math.PI
      return distance(q, root) > 1.2 * distance(onLoop(loop, angle), root)
    })
  return [3, 6, 12, 25, 50, 100, 200].map(loop).find(outside) ?? loop(400)
}

/** The point of the loop after an angle from 0 to 2π around its root. */
export function onLoop({ root, tip, radius, sharpness }: Loop, angle: number): Plane {
  const [x, y] = [tip[0] - root[0], tip[1] - root[1]]
  const reach = Math.hypot(x, y)
  const neck = ((1 + Math.cos(angle)) / 2) ** sharpness
  const size = (radius + (reach - radius) * neck) / reach
  const [c, s] = [size * Math.cos(angle), size * Math.sin(angle)]
  return [root[0] + c * x - s * y, root[1] + s * x + c * y]
}

/** How far z goes along the loop for each radian. */
export const pace = (loop: Loop, angle: number) =>
  distance(onLoop(loop, angle - 1e-4), onLoop(loop, angle + 1e-4)) / 2e-4

/** The place nearest to z, or nearly, that lies in the disk of the given radius and outside each
 * circle [center, radius]. null if a few tries find none. */
export function clear(z: Plane, radius: number, circles: readonly (readonly [Plane, number])[]) {
  let at = z
  for (let tries = 0; tries < 8; tries++) {
    for (const [center, room] of circles) {
      const d = distance(at, center)
      if (d < room) at = d > 0 ? between(center, at, room / d) : [center[0] + room, center[1]]
    }
    const far = Math.hypot(...at)
    if (far > radius) at = between([0, 0], at, radius / far)
  }
  const free = circles.every(([center, room]) => distance(at, center) > 0.999 * room)
  return free ? at : null
}

/** The part of the curve over the disk |z| ≤ RADIUS as one mesh, with the two sheets joined as w
 * joins them. `w` holds two numbers for each vertex. */
export function surfaceMesh(roots: Roots, height: number, rings = 56) {
  const { points, faces } = disk(rings)
  const lifts = gather(points, roots).map(z => principal(roots, z))
  const count = lifts.length
  const both = [...lifts, ...lifts.map(other)]

  // Vertices v and v + count are the two values over one z. From each corner, the next one on the
  // same sheet is the nearer of its two.
  const near = (v: number, target: number) => {
    const [p, q] = [both[v]!, both[target]!]
    return p[2] * q[2] + p[3] * q[3] >= 0 ? target : target + count
  }
  // Over a root the two values are one, and so are the two vertices.
  const single = (v: number) => (isZero(both[v]!) ? v % count : v)
  const across = (v: number) => (v + count) % (2 * count)
  const joined = faces.flatMap(face => {
    const first = face.findIndex(v => !isZero(lifts[v]!))
    const [p, q, r] = [0, 1, 2].map(k => face[(first + k) % 3]!) as [number, number, number]
    const sheet = isZero(lifts[q]!) ? [p, q, near(p, r)] : [p, near(p, q), near(p, r)]
    return [...sheet.map(single), ...sheet.map(across).map(single)]
  })

  const { keep, renumber } = used(joined, 2 * count)
  return {
    mesh: triangleMesh({
      x: Float64Array.from(keep.flatMap(v => inSpace(both[v]!, height))),
      faces: Uint32Array.from(joined, v => renumber[v]!),
    }),
    w: Float64Array.from(keep.flatMap(v => [both[v]![2], both[v]![3]])),
  }
}

export const inSpace = ([x, y, u]: Lift, height: number) => [x, y, height * u] as const

const isZero = ([, , u, v]: Lift) => u === 0 && v === 0

function used(faces: readonly number[], count: number) {
  const renumber = new Int32Array(count).fill(-1)
  const keep: number[] = []
  for (const v of faces) {
    if (renumber[v] === -1) renumber[v] = keep.push(v) - 1
  }
  return { keep, renumber }
}

/** Triangles on a disk: a center, then rings of 6, 12, 18, … points. */
function disk(rings: number) {
  const points: Plane[] = [[0, 0]]
  const faces: [number, number, number][] = []
  const first = (ring: number) => (ring === 0 ? 0 : 1 + 3 * ring * (ring - 1))
  for (let ring = 1; ring <= rings; ring++) {
    for (let k = 0; k < 6 * ring; k++) {
      const angle = (k / (6 * ring)) * 2 * Math.PI
      const r = (RADIUS * ring) / rings
      points.push([r * Math.cos(angle), r * Math.sin(angle)])
    }
    for (let side = 0; side < 6; side++) {
      const outer = (k: number) => first(ring) + ((side * ring + k) % (6 * ring))
      const inner = (k: number) =>
        first(ring - 1) + (ring === 1 ? 0 : (side * (ring - 1) + k) % (6 * (ring - 1)))
      for (let k = 0; k < ring; k++) {
        faces.push([inner(k), outer(k), outer(k + 1)])
        if (k < ring - 1) faces.push([inner(k), outer(k + 1), inner(k + 1)])
      }
    }
  }
  return { points, faces }
}

/** Move the points so that one lies on each root and the others crowd around it. There w grows
 * like √r, so a point at distance s goes to distance s²/reach, and the steps in w stay even. */
function gather(points: readonly Plane[], roots: Roots): readonly Plane[] {
  return roots.reduce((moved, root, k) => {
    const others = roots.filter((_, j) => j !== k)
    const free = Math.min(...others.map(q => distance(root, q) / 2), RADIUS - Math.hypot(...root))
    return crowd(moved, root, 0.95 * free)
  }, points)
}

function crowd(points: readonly Plane[], root: Plane, reach: number) {
  const nearest = points.reduce((best, p) => (distance(p, root) < distance(best, root) ? p : best))
  const shift = [root[0] - nearest[0], root[1] - nearest[1]] as const
  return points.map((p): Plane => {
    if (p === nearest) return root
    const d = distance(p, root)
    if (d >= reach) return p
    const fade = 1 - d / reach
    const [x, y] = [p[0] - root[0] + fade * shift[0], p[1] - root[1] + fade * shift[1]]
    const pull = Math.hypot(x, y) / reach
    return [root[0] + pull * x, root[1] + pull * y]
  })
}
