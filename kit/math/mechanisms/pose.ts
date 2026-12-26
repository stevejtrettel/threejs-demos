import { sparseCholesky, type Cholesky } from './cholesky.ts'
import { add, dot, largest, type BarEquations, type Vector } from './equations.ts'
import type { Skeleton } from './graph.ts'
import type { KineticMetric } from './kinetic.ts'

/** The bars are dependent here, or nearly so, and do not say how to go on. */
export class SingularPose extends RangeError {
  readonly margin: number
  constructor(margin: number) {
    super(
      'Singular pose: the bars are not independent here, so they do not say how the mechanism continues',
    )
    this.margin = margin
  }
}

/** The independent bars would allow a motion, but another bar would have to stretch. */
export class Locked extends RangeError {
  readonly bar: number
  constructor(bar: number) {
    super(`Locked: bar ${bar} would have to change its length`)
    this.bar = bar
  }
}

/** A pose where the bars in use are independent, ready for solving. Velocities
 * and displacements list every joint, like a pose. */
export interface RegularPose {
  readonly pose: Vector
  /** Distance from a singular pose, on a scale where a single bar has 1. It is
   * a lower bound for the least singular value of the rigidity matrix. */
  readonly margin: number
  /** The part of a velocity that the bars allow, by orthogonal projection in the
   * kinetic metric. */
  project(v: ArrayLike<number>): Vector
  /** The s with J W⁻¹ Jᵀ s = b on the independent bars. It is zero on the others. */
  balance(b: Vector): Vector
  /** Whether move() can go along the allowed displacement x. The proof that this
   * test is enough is in step.md. */
  canMove(x: Vector): boolean
  /** Take the allowed part of a displacement and correct it to end on a pose,
   * without passing a singular pose or changing branch. Undefined when it is
   * too long to be sure of that. Throws Locked. */
  move(z: Vector): { pose: Vector; displacement: Vector } | undefined
  /** For at(): the bars in use. */
  readonly selection: Selection
}

interface Selection {
  bars: readonly number[]
  factor: (A: (i: number, j: number) => number) => Cholesky | undefined
  /** The margin when these bars were chosen. */
  margin: number
}

export interface PoseSolverOptions {
  rank: number
  /** All bars, the best to rely on first. */
  order(pose: Vector): readonly number[]
  /** Poses with a smaller margin than this are singular. */
  smallestMargin: number
}

/** Solve for motions at a pose. The matrix is A = J W⁻¹ Jᵀ. Its entry for bars
 * e and f is coupling(e, f) times the cosine between them, and the coupling
 * depends only on the masses. It is zero unless the bars share a joint or have
 * mass, so A is sparse for a large mechanism of light bars. */
export function poseSolver(
  { dimension, pinned, bars }: Skeleton,
  equations: BarEquations,
  metric: KineticMetric,
  { rank, order, smallestMargin }: PoseSolverOptions,
) {
  const { inverse } = metric
  const count = bars.length
  const coupling = bars.map(({ a, b }) =>
    Float64Array.from(
      bars,
      ({ a: c, b: d }) => inverse(a, c) - inverse(a, d) - inverse(b, c) + inverse(b, d),
    ),
  )

  // The largest a single bar alone could make √A, which sets the scale of margins.
  const reference = Math.sqrt(Math.max(...coupling.map((row, e) => row[e]!)))

  // |D²c(v, w)| ≤ bend |v||w| in the kinetic norm. For one bar
  // |vₐ − v_b| ≤ √coupling(e, e) |v|. Over all bars Σ|wₐ − w_b|² ≤ λ|w|², where
  // λ is the largest eigenvalue of the coupling, at most its largest row sum.
  const oneBar = Math.max(...bars.map(({ length }, e) => Math.sqrt(coupling[e]![e]!) / length))
  const allBars = Math.max(...coupling.map(row => row.reduce((sum, x) => sum + Math.abs(x), 0)))
  const bend = oneBar * Math.sqrt(allBars)

  function select(chosen: readonly number[]): Selection {
    const factor = sparseCholesky(chosen.length, (i, j) => coupling[chosen[i]!]![chosen[j]!] !== 0)
    return { bars: chosen, factor, margin: 0 }
  }
  const everyBar = select(bars.map((_, e) => e))
  const choose = (pose: Vector) => (rank === count ? everyBar : select(order(pose).slice(0, rank)))

  function factorAt(u: Vector, { bars: chosen, factor }: Selection) {
    const factors = factor((i, j) => {
      const e = chosen[i]!
      const f = chosen[j]!
      return coupling[e]![f]! * equations.dotAt(u, e, u, f)
    })
    // 1/√tr(A⁻¹) is at most the square root of the least eigenvalue of A.
    const sigma = factors
      ? 1 / Math.sqrt(factors.traceOfInverseTimes((i, j) => Number(i === j)))
      : 0
    return { factors, sigma, margin: sigma / reference }
  }

  /** Factor the equations at a pose. Give the last pose visited, if there is
   * one, to go on relying on the same bars while they serve. */
  return function at(pose: Vector, last?: RegularPose): RegularPose {
    const u = equations.directions(pose)
    let selection = last?.selection ?? choose(pose)
    let found = factorAt(u, selection)
    if (!last) {
      selection = { ...selection, margin: found.margin }
    } else if (rank < count && !(found.margin >= Math.max(selection.margin / 2, smallestMargin))) {
      const other = choose(pose)
      const better = factorAt(u, other)
      if (better.margin > found.margin) {
        selection = other
        found = better
      }
      selection = { ...selection, margin: found.margin }
    }
    const { factors, sigma, margin } = found
    if (!factors || !(margin >= smallestMargin)) throw new SingularPose(margin)
    const chosen = selection.bars

    function balance(b: Vector) {
      const solution = factors!.solve(chosen.map(e => b[e]!))
      const s = new Float64Array(count)
      for (let i = 0; i < chosen.length; i++) s[chosen[i]!] = solution[i]!
      return s
    }

    /** The shortest displacement with Jx = b on the independent bars. */
    const undo = (b: Vector) => metric.raise(equations.forces(u, balance(b)))

    function project(v: ArrayLike<number>) {
      if (v.length !== pose.length)
        throw new RangeError(`Expected ${pose.length} components, ${dimension} for each joint`)
      const free = new Float64Array(v)
      for (let i = 0; i < free.length; i++) {
        if (!Number.isFinite(free[i])) throw new RangeError('Expected finite components')
        if (pinned[Math.floor(i / dimension)]) free[i] = 0
      }
      return add(free, -1, undo(equations.stretch(u, free)))
    }

    function canMove(x: Vector) {
      // How far the bars turn, and how long the first correction will be.
      const du = equations.directions(x)
      const turn = Math.sqrt(
        Math.max(
          0,
          factors!.traceOfInverseTimes((i, j) => {
            const e = chosen[i]!
            const f = chosen[j]!
            return coupling[e]![f]! * equations.dotAt(du, e, du, f)
          }),
        ),
      )
      const c = equations.second(x, x)
      const correction = Math.sqrt(Math.max(0, dot(c, balance(c)))) / 2
      return turn < 1 / 2 && (1 - turn) ** 2 >= (4 * correction * bend) / sigma
    }

    function move(z: Vector) {
      let x = project(z)
      if (!canMove(x)) return undefined
      // Lengths are only as exact as the coordinates they come from.
      const scale = Math.max(largest(pose), ...bars.map(bar => bar.length))
      let previous = Infinity
      for (let tries = 0; tries < 200; tries++) {
        const next = add(pose, 1, x)
        const errors = equations.errors(next)
        const error = Math.max(...chosen.map(e => Math.abs(errors[e]!)))
        // Correct until rounding stops the errors from shrinking.
        if (error === 0 || (error > previous / 2 && error < 1e-12 * scale)) {
          const stretched = errors.findIndex(c => Math.abs(c) > 1e-9 * scale)
          if (stretched >= 0) throw new Locked(bars[stretched]!.index)
          return { pose: next, displacement: x }
        }
        previous = error
        x = add(x, -1, undo(errors))
      }
      throw new RangeError('The bars could not be satisfied')
    }

    return { pose, margin, project, balance, canMove, move, selection }
  }
}
