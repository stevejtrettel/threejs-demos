import type { Equations } from './jacobian.ts'
import { factor, max, mix, sub, type Vector } from './rows.ts'

/** One point of a lifted path: f(point) = input at time t, up to `error`. */
export interface LiftSample {
  t: number
  input: Vector
  point: Vector
  error: number
}

const tolerance = 1e-12

/** Newton's method for f(point) = input, from a guess. It gives up where the
 * derivative is singular. Also returns the inverse derivative at the solution. */
export function correct(f: Equations, t: number, input: Vector, guess: Vector) {
  let point: Vector = guess.slice()
  for (let i = 0; i < 9; i++) {
    const { value, rows } = f.jacobian(point)
    if (!isFiniteVector(value) || !rows.every(isFiniteVector)) return undefined
    const residual = sub(input, value)
    const error = max(residual)
    const derivative = factor(rows)
    if (derivative.rank < point.length) return undefined
    const step = derivative.solve(residual)
    if (error <= tolerance && max(step) <= tolerance)
      return { sample: { t, input, point, error }, solve: derivative.solve }
    point = point.map((x, k) => x + step[k]!)
  }
  return undefined
}

function isFiniteVector(x: Vector) {
  return x.every(Number.isFinite)
}

/**
 * Lift a polygon through f, starting at the seed over its first vertex, with one
 * unit of time for each edge. If the lift cannot go on, the samples stop there.
 *
 * Each step predicts along the tangent and then corrects. A step that is too long
 * could land on another sheet, so it must pass two tests: the correction is small,
 * and the velocity changes little. Otherwise halve it. The tests are heuristics.
 * To certify a lift is a separate calculation.
 */
export function track(
  f: Equations,
  seed: Vector,
  polygon: readonly Vector[],
  steps: number,
  refinements: number,
) {
  const start = correct(f, 0, polygon[0]!, seed)
  if (!start || max(sub(start.sample.point, seed)) > 1e-9)
    throw new RangeError('Expected a regular seed over the first vertex')
  const samples: LiftSample[] = [start.sample]
  let current = start

  function step(t: number, input: Vector) {
    const { sample, solve } = current
    const change = sub(input, sample.input)
    const tangent = solve(change)
    const predicted = sample.point.map((x, i) => x + tangent[i]!)
    const next = correct(f, t, input, predicted)
    if (!next) return false
    const length = Math.max(1e-12, max(tangent))
    const smallCorrection = max(sub(next.sample.point, predicted)) <= 0.2 * length
    const steadyVelocity = max(sub(next.solve(change), tangent)) <= 0.4 * length
    if (!smallCorrection || !steadyVelocity) return false
    samples.push(next.sample)
    current = next
    return true
  }

  /** Reach time t, in halves if necessary, and those in halves again. */
  function advance(t: number, input: Vector, halvings: number): boolean {
    const from = current.sample
    if (step(t, input)) return true
    const middle = (from.t + t) / 2
    if (halvings === 0 || !(from.t < middle && middle < t)) return false
    return (
      advance(middle, mix(from.input, input, 0.5), halvings - 1) && advance(t, input, halvings - 1)
    )
  }

  for (let edge = 1; edge < polygon.length; edge++) {
    const [a, b] = [polygon[edge - 1]!, polygon[edge]!]
    for (let j = 1; j <= steps; j++) {
      const input = j === steps ? b : mix(a, b, j / steps)
      if (!advance(edge - 1 + j / steps, input, refinements)) return samples
    }
  }
  return samples
}
