import { add, dot, norm, scale, sub } from 'kit/math'

export type Point = readonly [number, number]

/** The term c e^{int}: a circle of radius |c| that turns n times, starting from c. */
export interface Circle {
  readonly n: number
  readonly start: Point
  readonly radius: number
}

export interface Series {
  readonly center: Point
  /** Every frequency from −HIGHEST to HIGHEST except 0, the largest circle first. */
  readonly circles: readonly Circle[]
  /** The mean of |f − center|² over the whole curve. */
  readonly spread: number
}

export const HIGHEST = 50
const TURN = 2 * Math.PI

const length = (loop: readonly Point[]) =>
  loop.reduce((sum, p, k) => sum + norm(sub(next(loop, k), p)), 0)
const next = (loop: readonly Point[], k: number) => loop[(k + 1) % loop.length]!
const turned = ([x, y]: Point, angle: number): Point => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return [c * x - s * y, s * x + c * y]
}

/** Chaikin's corner cutting. In the limit it is a closed quadratic spline. */
export function rounded(points: readonly Point[], rounds = 4): readonly Point[] {
  if (rounds === 0) return points
  const cut = points.flatMap((p, k): Point[] => {
    const q = next(points, k)
    return [add(scale(3 / 4, p), scale(1 / 4, q)), add(scale(1 / 4, p), scale(3 / 4, q))]
  })
  return rounded(cut, rounds - 1)
}

/**
 * The Fourier series of a closed polygon, run through at constant speed for t
 * from 0 to 2π. The velocity v only jumps, at the corners, so integrating by
 * parts twice gives each coefficient exactly:
 *
 *   c_n = −1/(2πn²) Σ (jump of v at t_k) e^{−int_k}.
 */
export function fourierSeries(loop: readonly Point[]): Series {
  const total = length(loop)
  const corners = cornersOf(loop, total)
  const circles: Circle[] = []
  for (let n = -HIGHEST; n <= HIGHEST; n++) {
    if (n === 0) continue
    let sum: Point = [0, 0]
    for (const { time, jump } of corners) sum = add(sum, turned(jump, -n * time))
    const start = scale(-1 / (TURN * n * n), sum)
    circles.push({ n, start, radius: norm(start) })
  }
  circles.sort((a, b) => b.radius - a.radius)
  return { ...moments(loop, total), circles }
}

function cornersOf(loop: readonly Point[], total: number) {
  const speed = total / TURN
  const edges = loop
    .map((p, k) => sub(next(loop, k), p))
    .filter(edge => norm(edge) > 0)
    .map(edge => ({ duration: norm(edge) / speed, velocity: scale(speed / norm(edge), edge) }))
  let time = 0
  return edges.map(({ duration, velocity }, k) => {
    const corner = { time, jump: sub(velocity, edges.at(k - 1)!.velocity) }
    time += duration
    return corner
  })
}

/** The mean of the curve and its mean square distance from there, exact on each edge. */
function moments(loop: readonly Point[], total: number) {
  let center: Point = [0, 0]
  let square = 0
  loop.forEach((p, k) => {
    const q = next(loop, k)
    const weight = norm(sub(q, p)) / total
    center = add(center, scale(weight / 2, add(p, q)))
    square += (weight * (dot(p, p) + dot(p, q) + dot(q, q))) / 3
  })
  return { center, spread: square - dot(center, center) }
}

/** The centers of the first circles at time t, and last the tip of the chain. */
export function chain({ center, circles }: Series, count: number, t: number): Point[] {
  const joints = [center]
  for (const { n, start } of circles.slice(0, count)) {
    joints.push(add(joints.at(-1)!, turned(start, n * t)))
  }
  return joints
}

/** By Parseval, the rms distance from the curve to the tip, as a part of the size of the curve. */
export function distance({ circles, spread }: Series, count: number) {
  const kept = circles.slice(0, count).reduce((sum, { radius }) => sum + radius ** 2, 0)
  return Math.sqrt(Math.max(0, 1 - kept / spread))
}

/** Fermi, on von Neumann: “With four parameters I can fit an elephant, and with five I can make him wiggle his trunk.” */
export const elephant: readonly Point[] = [
  [-3.2, 0.7],
  [-3.55, 0.0],
  [-3.75, -0.8],
  [-3.5, -0.8],
  [-3.3, -0.1],
  [-2.95, 0.3],
  [-2.8, -0.6],
  [-2.35, -1.4],
  [-2.35, -2.35],
  [-2.3, -2.4],
  [-1.3, -2.4],
  [-1.25, -2.35],
  [-1.3, -1.4],
  [-1.1, -0.8],
  [-0.5, -0.95],
  [0.2, -0.85],
  [0.5, -1.3],
  [0.45, -2.35],
  [0.5, -2.4],
  [1.45, -2.4],
  [1.5, -2.35],
  [1.45, -1.3],
  [1.6, -0.5],
  [1.85, -0.05],
  [2.2, 0.05],
  [2.35, -0.5],
  [2.5, -1.2],
  [2.9, -1.75],
  [3.6, -1.75],
  [4.05, -1.2],
  [4.0, -0.6],
  [3.75, -0.6],
  [3.7, -1.05],
  [3.4, -1.25],
  [3.15, -0.9],
  [3.05, -0.1],
  [2.9, 0.9],
  [2.6, 1.8],
  [2.0, 2.35],
  [1.3, 2.25],
  [0.8, 1.75],
  [0.2, 1.85],
  [-1.0, 2.1],
  [-2.3, 1.75],
  [-3.0, 1.2],
]
