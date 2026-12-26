import { EvaluationError } from '../domain.ts'
import {
  pushJet,
  series as seriesOf,
  stack,
  type Formula,
  type Local,
  type NumericalMap,
} from '../functions/index.ts'
import { borderedSystem, type BorderedSystem, type Tolerances } from './bordered.ts'
import { check, max, type Vector } from './rows.ts'
import { solutionJet } from './solution-jet.ts'

/** Conditions that single out one branch when the equations have several
 * solutions. A solution that fails them is an error. There is no search for
 * another, since that would be a guess about which branch was wanted. */
export interface Conditions {
  /** Which coordinates may be asked for. */
  domain?: (u: Vector) => boolean
  /** Whether a solution is on the wanted branch. */
  accepts?: (point: Vector, u: Vector) => boolean
}

/**
 * Coordinates u = G(x) on the level set F(x) = 0 near a center, and their
 * inverse u ↦ x, called `lift`. The equations of F listed in `active` are
 * independent there and imply the others.
 *
 * Every solution starts again from the center. If it continued from the last
 * one, the value would depend on the order of the questions.
 */
export function localChart(
  F: Formula,
  G: Formula,
  center: Vector,
  active: readonly number[],
  tolerances: Tolerances,
  { domain, accepts }: Conditions,
) {
  const n = F.source.size
  const m = F.target.size
  const d = G.target.size
  const system = borderedSystem(F, G, active, tolerances)
  const origin = system.coordinates(center)
  const start = { x: center, linear: system.at(center) }

  function recover(u: Vector) {
    check(u, d)
    if (domain && !domain(u.slice()))
      throw new EvaluationError('outside', 'local parameter domain', ...u)
    const root = newton(system, start, u, tolerances.tolerance)
    // Newton's steps leave the level set, where the rank can be higher.
    if (active.length < m) root.linear.requireRank()
    if (accepts && !accepts(root.x.slice(), u.slice()))
      throw new EvaluationError('outside', 'requested branch', ...u)
    return root
  }

  /** The solution with coordinates u, its derivative, and how well it was found. */
  function correct(u: Vector) {
    const { x, linear, iterations, residual, correction } = recover(u)
    const differential: Local = {
      value: x,
      push(v, out) {
        requireSize(out, n)
        const rhs = new Float64Array(m + d)
        rhs.set(check(v, d), m)
        out.set(linear.solve(rhs))
      },
      pull(w, out) {
        requireSize(out, d)
        out.set(linear.pull(w))
      },
    }
    return { differential, iterations, residual, correction, ...tolerances }
  }

  let both: Formula | undefined
  const lift: NumericalMap = {
    source: G.target,
    target: F.source,
    run(u, out) {
      requireSize(out, n)
      out.set(recover(u).x)
    },
    linearize: u => correct(u).differential,
    pushJet(input) {
      const { x, linear } = recover(input.value)
      both ??= stack(F, G)
      return solutionJet(both, input, x, linear.solve)
    },
  }

  /** The solution along the line origin + t direction, to order k in t. */
  function series(direction: Vector, k: number) {
    const result = seriesOf(lift, origin, direction, k)
    return {
      coefficients: Array.from({ length: k + 1 }, (_, i) => result.coefficient(i)),
      observe(h: Formula) {
        if (h.source !== F.source) throw new TypeError('Wrong observation space')
        return pushJet(h, result)
      },
    }
  }

  return { origin: origin.slice(), lift, correct, series }
}

function requireSize(out: Vector, size: number) {
  if (out.length !== size) throw new RangeError('Wrong output size')
}

interface Linearized {
  x: Vector
  linear: ReturnType<BorderedSystem['at']>
}

/** Newton's method for F(x) = 0, G(x) = u. */
function newton(system: BorderedSystem, start: Linearized, u: Vector, tolerance: number) {
  let x: Vector = start.x.slice()
  let linear = start.linear
  for (let iterations = 0; iterations <= 16; iterations++) {
    const { step, residual } = linear.newton(u)
    // Near a fold a small residual can hide a large distance to the solution, so
    // the next step must be small as well. Test all of it, not a shortened one.
    const correction = max(step)
    if (residual <= tolerance && correction <= tolerance)
      return { x, linear, iterations, residual, correction }
    if (iterations === 16) break
    const next = descend(system, x, step, u, residual)
    if (!next) break
    x = next
    linear = system.at(x)
  }
  throw new RangeError('Unresolved chart solve')
}

/** The first of the points x + step, x + step/2, … with a smaller residual. */
function descend(system: BorderedSystem, x: Vector, step: Vector, u: Vector, residual: number) {
  for (let h = 1; h >= 1 / 128; h /= 2) {
    const next = x.map((t, i) => t + h * step[i]!)
    if (system.residual(next, u) < residual) return next
  }
  return undefined
}
