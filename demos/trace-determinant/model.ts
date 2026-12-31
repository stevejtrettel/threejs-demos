// The linear flows of the plane, one for each trace and determinant.
import type { Pair } from 'kit/math'

export type Matrix = readonly [Pair, Pair]

/** How much of a shear is left on the parabola. */
const SHEAR = 0.5

/**
 * A matrix with trace T and determinant D that changes continuously with them. It is T/2 plus a
 * matrix N of trace 0 and determinant δ = D − T²/4. Off the parabola every matrix with this trace
 * and determinant is this one in other coordinates. On it, this is the one with a single
 * eigendirection.
 */
export function matrix([T, D]: Pair): Matrix {
  const { half, delta, beta } = parts([T, D])
  return [
    [half, beta],
    [-delta / beta, half],
  ]
}
function parts([T, D]: Pair) {
  const half = T / 2
  const delta = D - half ** 2
  return { half, delta, beta: Math.sqrt(Math.abs(delta) + SHEAR ** 2) }
}

/** Where the flow of x′ = Ax takes a point in time t, exactly. N² = −δ, so exp(tN) is a cosine
 * and a sine of √δ t, or their hyperbolic forms. */
export function flow(at: Pair, t: number): (point: Pair) => Pair {
  const { half, delta, beta } = parts(at)
  const rate = Math.sqrt(Math.abs(delta))
  const [cos, sin] =
    delta > 0
      ? [Math.cos(rate * t), Math.sin(rate * t) / rate]
      : [Math.cosh(rate * t), rate > 0 ? Math.sinh(rate * t) / rate : t]
  const grow = Math.exp(half * t)
  return ([x, y]) => [
    grow * (cos * x + sin * beta * y),
    grow * (cos * y - (sin * delta * x) / beta),
  ]
}

/** The directions that the flow keeps. */
export function eigenlines(at: Pair): Pair[] {
  const { delta, beta } = parts(at)
  if (delta > 0) return []
  const slope = Math.sqrt(-delta)
  return delta < 0
    ? [
        [beta, slope],
        [beta, -slope],
      ]
    : [[1, 0]]
}

export function kindOf([T, D]: Pair) {
  const way = T < 0 ? 'sink' : 'source'
  if (T === 0 && D === 0) return 'Shear'
  if (D === 0) return T < 0 ? 'Attracting line' : 'Repelling line'
  if (D < 0) return 'Saddle'
  if (Math.abs(T * T - 4 * D) < 1e-9) return `Improper ${way}`
  if (T === 0) return 'Center'
  return T * T > 4 * D ? `Nodal ${way}` : `Spiral ${way}`
}

/** Settle on a border that is close: centers, the parabola, or determinant zero. */
export function snapped([T, D]: Pair): Pair {
  const t = Math.abs(T) < 0.12 ? 0 : T
  const parabola = t ** 2 / 4
  const away = Math.abs(D - parabola)
  if (away < 0.09 && away < Math.abs(D)) return [t, parabola]
  return [t, Math.abs(D) < 0.1 ? 0 : D]
}

const TOUR = { center: 1.25, across: 3, up: 2.55 }

/** One step of a trip through every region, along an ellipse. From anywhere else it first comes
 * back to the ellipse. */
export function toured([T, D]: Pair, dt: number): Pair {
  const [x, y] = [T / TOUR.across, (D - TOUR.center) / TOUR.up]
  const angle = Math.atan2(x, y) + 0.085 * dt
  const size = 1 + (Math.hypot(x, y) - 1) * Math.exp(-dt)
  return [TOUR.across * size * Math.sin(angle), TOUR.center + TOUR.up * size * Math.cos(angle)]
}

const LIFE = 2.6
const SPEED = 0.55
const TAIL = 0.16

/** A number from 0 to 1 that looks random and is always the same for the same k. */
const chance = (k: number) => {
  const x = Math.sin(12.9898 * k + 4.1414) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Short pieces of trajectories at a moment. Each lives for a while somewhere in the window and is
 * then born elsewhere, so no part of the plane runs empty. They depend on nothing but the time,
 * and undo and a slider can go anywhere. The pieces come in groups, from new and old, which are
 * faint, to those in the middle of life.
 */
export function streaks(at: Pair, time: number, [width, height]: Pair, count: number) {
  const groups: Pair[][][] = [[], [], []]
  for (let i = 0; i < count; i++) {
    const clock = time / LIFE + chance(i)
    const turn = Math.floor(clock)
    const part = clock - turn
    const seed = 7 * i + 1000003 * (turn % 997)
    const start: Pair = [
      (chance(seed + 1) - 0.5) * 2 * width,
      (chance(seed + 2) - 0.5) * 2 * height,
    ]
    const age = part * LIFE
    const piece = [0, 1, 2, 3].map(k => flow(at, SPEED * Math.max(0, age - (k * TAIL) / 3))(start))
    const [x, y] = piece[0]!
    if (Math.abs(x) > 1.2 * width || Math.abs(y) > 1.2 * height) continue
    groups[Math.min(2, Math.floor(6 * Math.min(part, 1 - part)))]!.push(piece)
  }
  return groups
}
