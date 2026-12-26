import { refine, type Pair } from 'kit/math'
import { metricOn, type MetricField } from 'kit/math/motion'
import { space } from 'kit/math/functions'

// The equatorial plane of a Kerr black hole of mass 1 and spin a, turning counterclockwise.
//
// The coordinates (t, x, y) are Kerr and Schild's: x + iy = (r + ia) exp(iφ). Light falls through
// the horizon in them without winding forever, and far away they are those of flat space, so a
// ray that arrives along the line y = b has L/E = b. The circle r = const has radius √(r² + a²).

const spacetime = space('t, x, y', 3)

export function kerr(a: number): MetricField {
  return metricOn(spacetime, (_t, x, y) => {
    const r = x
      .square()
      .add(y.square())
      .sub(a * a)
      .sqrt()
    const across = r.square().add(a * a)
    // The metric is flat space plus (2/r) k ⊗ k, where k is the covector of infalling light.
    const kx = r.mul(x).add(y.mul(a)).div(across)
    const ky = r.mul(y).sub(x.mul(a)).div(across)
    const s = r.reciprocal().mul(2)
    return [
      [s.sub(1), s.mul(kx), s.mul(ky)],
      [s.mul(kx), s.mul(kx.square()).add(1), s.mul(kx).mul(ky)],
      [s.mul(ky), s.mul(kx).mul(ky), s.mul(ky.square()).add(1)],
    ]
  })
}

/** The radius at which the circle of Boyer–Lindquist radius r is drawn. */
export const drawnRadius = (r: number, a: number) => Math.hypot(r, a)

const radiusAt = (x: number, y: number, a: number) => Math.sqrt(x * x + y * y - a * a)

export const horizonRadius = (a: number) => 1 + Math.sqrt(1 - a * a)

/** In the equatorial plane the ergosphere's edge does not depend on the spin. */
export const ergosphereRadius = 2

/** Light can circle at one radius with the spin, and at another against it (Bardeen, 1972). */
export function photonOrbits(a: number) {
  const orbit = (spin: number) => 2 * (1 + Math.cos((2 / 3) * Math.acos(-spin)))
  return { along: orbit(a), against: orbit(-a) }
}

/** The hole takes the light with L/E strictly between these two numbers. */
export function capturedBeam(a: number) {
  const edge = (spin: number) => 6 * Math.cos(Math.acos(-spin) / 3) - spin
  return { along: edge(a), against: -edge(-a) }
}

export interface Ray {
  readonly points: readonly Pair[]
  readonly captured: boolean
  /** The angle through which the ray has turned, counterclockwise. */
  readonly turned: number
  /** The least Boyer–Lindquist radius on the ray. */
  readonly closest: number
}

const FAR = 1000

/** The null vector to the future over a direction in the plane. */
function light(g: MetricField, at: readonly number[], [x, y]: Pair) {
  const { inner } = g.at(at)
  const time = [1, 0, 0]
  const direction = [0, x, y]
  const tt = inner(time, time)
  const tx = inner(time, direction)
  return [(-tx - Math.sqrt(tx * tx - tt * inner(direction, direction))) / tt, x, y]
}

/** The geodesic that comes in from the far right along y = b, to the horizon or far away again. */
export function lightRay(g: MetricField, a: number, b: number) {
  const start = [0, FAR, b]
  const r = (state: ArrayLike<number>) => radiusAt(state[1]!, state[2]!, a)
  const horizon = horizonRadius(a)
  return g.geodesic(start, light(g, start, [-1, 0]), 4 * FAR, {
    tolerance: 1e-8,
    events: [
      { name: 'horizon', g: (_s, state) => r(state) - horizon, terminal: true },
      { name: 'away', g: (_s, state) => r(state) - FAR, direction: 1, terminal: true },
    ],
  })
}

export function traceRay(g: MetricField, a: number, b: number): Ray {
  const ray = lightRay(g, a, b)
  if (!ray.endedBy) throw new RangeError(`the ray at b = ${b.toFixed(3)} could not be followed`)

  const { samples } = refine(
    [0, ray.t],
    s => {
      const { point, velocity } = ray.at(s)
      const at: Pair = [point[1]!, point[2]!]
      return { at, r: radiusAt(...at, a), heading: Math.atan2(velocity[2]!, velocity[1]!) }
    },
    {
      intervals: 16,
      maxSamples: 4000,
      score(p, q, from, to) {
        const chord = Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1])
        const sagitta = (chord * Math.abs(turnBetween(p.heading, q.heading))) / 8
        return Math.max(sagitta / 0.002, (to - from) / (Math.min(p.r, q.r) / 8))
      },
    },
  )
  const steps = samples.map(sample => sample.value)
  return {
    points: steps.map(step => step.at),
    captured: ray.endedBy.name === 'horizon',
    turned: steps.reduce(
      (sum, step, i) => (i ? sum + turnBetween(steps[i - 1]!.heading, step.heading) : 0),
      0,
    ),
    closest: Math.min(...steps.map(step => step.r)),
  }
}

/** The angle from one heading to another, between −π and π. */
const turnBetween = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from))
