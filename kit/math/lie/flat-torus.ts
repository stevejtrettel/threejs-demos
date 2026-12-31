import type { Pair, Triple } from '../domain.ts'
import { cross, normalize } from '../points.ts'
import { root } from '../root.ts'
import { hopfWindow } from './hopf.ts'
import { hopfTorus, type SphereLoop } from './hopf-torus.ts'
import { SU2 } from './su2.ts'

const { PI, sin, cos } = Math

/**
 * The flat torus of any shape, as a surface in S³. This is Pinkall's theorem: it consists of the
 * Hopf fibers over a closed curve on the sphere. For a rectangle that curve is a circle, and for
 * the others we take a wave around a circle.
 *
 * The shape is that of the lattice with periods 1 and τ = x + iy, where 0 ≤ x ≤ ½ and |τ| ≥ 1. Every
 * flat torus has one such τ, up to its size and mirror images.
 *
 *     const torus = flatTorus([0.5, Math.sqrt(3) / 2])
 *     torus.at(x, y) // the plane rolled onto it, without stretching
 *     torus.sides // the two periods, as vectors of that plane
 */
export function flatTorus(tau: Pair, { waves = 4 }: { waves?: number } = {}) {
  const loop = loopOf(waveFor(tau, waves))
  const torus = hopfTorus(loop, PI)
  const height = torus.length / 2
  // The rows close up only after a turn along the fibers, which is spread evenly.
  const twist = torus.phase / height
  // Enough that the crests of the waves, where they bend most, are smooth.
  const COUNT = 1024
  const rows = Array.from({ length: COUNT }, (_, i) => {
    const fiber = torus.fiber(i / COUNT)
    const point = fiber.lift(0)
    // Going across the fibers is turning about the normal of the curve.
    const { point: p, velocity } = loop(fiber.t)
    const across = SU2.mul([0, ...cross(p, normalize(velocity))], point)
    const along = turnedBy(point, PI / 2)
    const slope = across.map((c, k) => ((c - twist * along[k]!) * height) / COUNT)
    return { point, slope }
  })
  const row = (i: number) => rows[((i % COUNT) + COUNT) % COUNT]!

  /** The point of S³ at a place of the plane, with unit tangents along and across the fibers. */
  function at(x: number, y: number) {
    const place = (y / height) * COUNT
    const i = Math.floor(place)
    const s = place - i
    const [{ point: p, slope: u }, { point: q, slope: v }] = [row(i), row(i + 1)]
    const point = [0, 0, 0, 0]
    const across = [0, 0, 0, 0]
    for (let c = 0; c < 4; c++) {
      // The cubic with these values and slopes at the two rows.
      const [a, b] = [u[c]!, v[c]!]
      const rise = q[c]! - p[c]!
      const [second, third] = [3 * rise - 2 * a - b, a + b - 2 * rise]
      point[c] = p[c]! + s * (a + s * (second + s * third))
      across[c] = ((a + s * (2 * second + 3 * s * third)) * COUNT) / height
    }
    const angle = x + twist * y
    const lifted = turnedBy(point, angle)
    const alongFiber = turnedBy(point, angle + PI / 2)
    return {
      point: asPoint(lifted),
      along: asPoint(alongFiber),
      across: asPoint(turnedBy(across, angle).map((c, i) => c + twist * alongFiber[i]!)),
    }
  }

  /** The same in space, in the picture that `hopfWindow` gives, with the axis of the torus along
   * the third direction. It is conformal: the tangents stay perpendicular and equally long. */
  function seen(x: number, y: number) {
    const { point, along, across } = at(x, y)
    const place = hopfWindow(point)
    const push = ([w, x, y, z]: SU2): Triple => {
      const below = 1 + point[3]
      return upright([
        (y - place[0] * z) / below,
        (-w - place[1] * z) / below,
        (x - place[2] * z) / below,
      ])
    }
    return { point: upright(place), along: push(along), across: push(across) }
  }

  const second: Pair = [-torus.phase, height]
  const sides: readonly [Pair, Pair] = [[second[0] + 2 * PI, height], second]
  return { loop, sides, at, seen }
}
export type FlatTorus = ReturnType<typeof flatTorus>

const asPoint = (q: readonly number[]) => q as unknown as SU2
const upright = ([x, y, z]: Triple): Triple => [z, x, y]

/** The mean of a periodic function, which equal steps give to all digits. */
function mean(f: (angle: number) => number) {
  const steps = 240
  let sum = 0
  for (let i = 0; i < steps; i++) sum += f((2 * PI * i) / steps)
  return sum / steps
}

/** A curve that goes once around the sphere at the latitude `middle + swing cos(waves · longitude)`. */
interface Wave {
  readonly waves: number
  readonly swing: number
  readonly middle: number
}

const loopOf =
  ({ waves, swing, middle }: Wave): SphereLoop =>
  t => {
    const [turn, longitude] = [2 * PI, 2 * PI * t]
    const latitude = middle + swing * cos(waves * longitude)
    const rise = -waves * turn * swing * sin(waves * longitude)
    const [x, y] = [cos(longitude), sin(longitude)]
    const [r, z] = [cos(latitude), sin(latitude)]
    return {
      point: [r * x, r * y, z],
      velocity: [-z * rise * x - r * turn * y, -z * rise * y + r * turn * x, r * rise],
    }
  }

const lengthOf = ({ waves, swing, middle }: Wave) =>
  2 *
  PI *
  mean(angle =>
    Math.hypot(waves * swing * sin(waves * angle), cos(middle + swing * cos(waves * angle))),
  )

/**
 * The wave whose torus has the shape τ, where 0 ≤ Re τ ≤ ½ and |τ| ≥ 1.
 *
 * A curve of length L around an area A gives the lattice of 2π and −A/2 + iL/2. So for the lattice
 * of 1 and τ take the basis whose quotient is 1/(1 − τ) − 1. This turns the tori of revolution,
 * where Re τ = 0, into circles of latitude, and all the others into waves around them.
 */
function waveFor([x, y]: Pair, waves: number): Wave {
  if (!(x >= 0 && x <= 0.5 && y > 0 && Math.hypot(x, y) > 1 - 1e-9))
    throw new RangeError(`Expected a shape with 0 ≤ Re τ ≤ 1/2 and |τ| ≥ 1, received ${x} + ${y}i`)
  const size = (1 - x) ** 2 + y ** 2
  const length = (4 * PI * y) / size
  // The mean of sin(latitude) fixes the area. For our waves it is sin(middle) times a number that
  // does not depend on the middle.
  const height = (2 * (1 - x)) / size - 1
  const damping = (swing: number) => mean(angle => cos(swing * cos(angle)))
  const wave = (swing: number): Wave => ({
    waves,
    swing,
    middle: Math.asin(Math.max(-1, Math.min(1, height / damping(swing)))),
  })
  const missing = (swing: number) => lengthOf(wave(swing)) - length
  if (missing(0) > -1e-9) return wave(0)
  const most = root(swing => damping(swing) - Math.abs(height), [0, 2.5])
  return wave(root(missing, [0, most]))
}

/** q exp(angle k), which goes along the Hopf fiber. */
function turnedBy([w, x, y, z]: readonly number[], angle: number): readonly number[] {
  const [c, s] = [cos(angle), sin(angle)]
  return [w! * c - z! * s, x! * c + y! * s, y! * c - x! * s, z! * c + w! * s]
}
