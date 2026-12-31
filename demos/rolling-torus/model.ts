// Every flat torus is the set of Hopf fibers over some closed curve on the sphere (Pinkall). Here is
// a curve for each shape, and the torus unrolling into its flat sheet.
import {
  add,
  cross,
  dot,
  norm,
  normalize,
  root,
  scale,
  sub,
  type Pair,
  type Triple,
} from 'kit/math'
import { hopfTorus, SO3, SU2, type SphereLoop } from 'kit/math/lie'

const { PI, sin, cos, sqrt } = Math

/** The mean of a periodic function, which equal steps give to all digits. */
function mean(f: (angle: number) => number) {
  const steps = 240
  let sum = 0
  for (let i = 0; i < steps; i++) sum += f((2 * PI * i) / steps)
  return sum / steps
}

/** A curve that goes once around the sphere at the latitude `middle + swing cos(waves · longitude)`. */
export interface Wave {
  readonly waves: number
  readonly swing: number
  readonly middle: number
}

export const loopOf =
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
 * The wave whose torus has the shape τ, for 0 ≤ Re τ ≤ ½ and |τ| ≥ 1.
 *
 * A curve of length L around an area A gives the lattice of 2π and −A/2 + iL/2. So for the lattice
 * of 1 and τ take the basis whose quotient is 1/(1 − τ) − 1. This turns the tori of revolution,
 * where Re τ = 0, into circles of latitude, and all the others into waves around them.
 */
export function waveFor([x, y]: Pair, waves: number): Wave {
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

/** The flat plane rolled onto the torus in S³: (x, y) goes x along a fiber and y across them. */
export function rolling(wave: Wave) {
  const loop = loopOf(wave)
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

  /** A point of S³ and its derivatives along and across the fibers. */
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
      point: lifted,
      along: alongFiber,
      across: turnedBy(across, angle).map((c, i) => c + twist * alongFiber[i]!),
    }
  }

  const second: Pair = [-torus.phase, height]
  return { at, sides: [[second[0] + 2 * PI, height], second] as readonly [Pair, Pair] }
}

/** q exp(angle k), which goes along the Hopf fiber. */
function turnedBy([w, x, y, z]: readonly number[], angle: number): readonly number[] {
  const [c, s] = [cos(angle), sin(angle)]
  return [w! * c - z! * s, x! * c + y! * s, y! * c - x! * s, z! * c + w! * s]
}

/** The picture of S³ in space that kit/math/lie calls `hopfWindow`, with derivatives. */
function seen(q: readonly number[]): Triple {
  const [w, x, y, z] = q as unknown as SU2
  return [y / (1 + z), -w / (1 + z), x / (1 + z)]
}
function seenVector(q: readonly number[], v: readonly number[]): Triple {
  const p = seen(q)
  const [w, x, y, z] = v as unknown as SU2
  const below = 1 + q[3]!
  return [(y - p[0] * z) / below, (-w - p[1] * z) / below, (x - p[2] * z) / below]
}
/** With the axis of the torus upward. */
const upright = ([x, y, z]: Triple): Triple => [z, x, y]

/**
 * The sheet at each stage. At 1 it is the torus. At t it is the same sheet on the torus of a
 * 3-sphere 1/t times as large, seen from the same place, so at 0 it is flat. It never stretches in
 * the sphere. The picture in space changes sizes but not angles.
 */
export function unrolling(tau: Pair, waves: number) {
  const { at, sides } = rolling(waveFor(tau, waves))
  // Between a crest and a trough, where the torus bends least.
  const start = top(at, sides[1][1] / (4 * waves))
  const middle = place(at, start)
  const [a, b] = sides
  const toPlane = (s: number, t: number): Pair => [s * a[0] + t * b[0], s * a[1] + t * b[1]]

  // Lay the flat sheet level, with its first side to the right.
  const level = turnTo(middle.normal, [0, 0, middle.normal[2] < 0 ? -1 : 1])
  const [sx, sy] = toPlane(1, 0)
  const side = SO3.act(level, add(scale(sx, middle.along), scale(sy, middle.across)))
  const straight = SO3.exp([0, 0, -Math.atan2(side[1], side[0])])
  const tilt = SO3.log(level)

  return function stage(t: number) {
    const turn = SO3.mul(straight, SO3.exp(scale(1 - t, tilt)))
    /** The place of (s, u), where the sheet is the square from −½ to ½. */
    function raw(s: number, u: number): Triple {
      const [x, y] = toPlane(s, u)
      if (t < 1e-4) return SO3.act(turn, add(scale(x, middle.along), scale(y, middle.across)))
      const { point } = place(at, [start[0] + t * x, start[1] + t * y])
      return SO3.act(turn, scale(1 / t, sub(point, middle.point)))
    }
    function partials(s: number, u: number) {
      const [x, y] = toPlane(s, u)
      const { along, across } = place(at, [start[0] + t * x, start[1] + t * y])
      const turned = ([x, y]: Pair) =>
        SO3.act(turn, scale(size, add(scale(x, along), scale(y, across))))
      return { u: turned(a), v: turned(b) }
    }
    // Keep it in the middle of the picture and of one size.
    const { center, radius } = ballAround(raw)
    const size = 1 / radius
    const point = (s: number, u: number) => scale(size, sub(raw(s, u), center))
    return { point, partials }
  }
}
export type Stage = ReturnType<ReturnType<typeof unrolling>>

type At = ReturnType<typeof rolling>['at']

function place(at: At, [x, y]: Pair) {
  const { point, along, across } = at(x, y)
  const [u, v] = [along, across].map(w => upright(seenVector(point, w))) as [Triple, Triple]
  return { point: upright(seen(point)), along: u, across: v, normal: normalize(cross(u, v)) }
}

/** The highest place on one fiber, where the torus is nearly level. */
function top(at: At, y: number): Pair {
  let best: Pair = [0, y]
  for (let i = 0; i < 720; i++) {
    const here: Pair = [(2 * PI * i) / 720, y]
    if (place(at, here).point[2] > place(at, best).point[2]) best = here
  }
  return best
}

function turnTo(from: Triple, to: Triple): SO3 {
  const axis = cross(from, to)
  const sine = norm(axis)
  return sine < 1e-12 ? SO3.identity : SO3.exp(normalize(axis), Math.atan2(sine, dot(from, to)))
}

function ballAround(point: (s: number, u: number) => Triple) {
  const N = 18
  const places = Array.from({ length: (N + 1) ** 2 }, (_, k) =>
    point((k % (N + 1)) / N - 0.5, Math.floor(k / (N + 1)) / N - 0.5),
  )
  const bound = (i: 0 | 1 | 2, pick: (...x: number[]) => number) => pick(...places.map(p => p[i]))
  const center = ([0, 1, 2] as const).map(
    i => (bound(i, Math.min) + bound(i, Math.max)) / 2,
  ) as unknown as Triple
  return { center, radius: Math.max(...places.map(p => norm(sub(p, center)))) }
}

export const shapes = { Square: [0, 1], Hexagonal: [0.5, sqrt(3) / 2] } as const satisfies Record<
  string,
  Pair
>
export const HIGHEST = 2.2

/** The nearest shape on the chart. */
export function allowed([x, y]: Pair): Pair {
  const a = Math.max(0, Math.min(0.5, x))
  return [a, Math.max(sqrt(1 - a * a), Math.min(HIGHEST, y))]
}

// It lies flat for a moment, rolls up, rests as a torus and unrolls.
const [FLAT, ROLL, REST] = [1.5, 5, 3]
export const PERIOD = FLAT + 2 * ROLL + REST

export function rolledAt(time: number) {
  const t = time % PERIOD
  const ease = (x: number) => (1 - cos(PI * Math.max(0, Math.min(1, x)))) / 2
  return t < FLAT + ROLL + REST
    ? ease((t - FLAT) / ROLL)
    : 1 - ease((t - FLAT - ROLL - REST) / ROLL)
}
/** A time at which it is rolled up this far, on the way up. */
export const timeOf = (rolled: number) => FLAT + (ROLL * Math.acos(1 - 2 * rolled)) / PI
