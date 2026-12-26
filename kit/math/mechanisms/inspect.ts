import { matrix } from '../linear/matrix.ts'
import { dot, largest, type BarEquations, type Vector } from './equations.ts'
import type { Skeleton } from './graph.ts'
import type { KineticMetric } from './kinetic.ts'
import { rigidMotions } from './rigid-motions.ts'
import { orthonormal, rigidity } from './rigidity.ts'

/** What the bars allow at a pose.
 *
 * - `regular`: the bars are independent. Every motion here is real.
 * - `redundant`: some bars are dependent, but every motion keeps them all to
 *   second order. Bricard's octahedron is one.
 * - `rigid`: nothing can move, even to first order.
 * - `locked`: the shape can start to change, but no change passes to second order.
 * - `crossing`: the shapes near this one form a quadratic cone. Motions meet here.
 * - `undecided`: dependent bars that this test cannot settle. */
export type PoseKind = 'regular' | 'redundant' | 'rigid' | 'locked' | 'crossing' | 'undecided'

export interface Inspection {
  kind: PoseKind
  /** The number of independent bars. */
  rank: number
  /** Velocities that stretch no bar to first order, orthonormal in the kinetic metric. */
  motions: Vector[]
  /** Forces in the bars that balance at every free joint, one number per bar of the graph. */
  stresses: Vector[]
}

/** The second-order test of Connelly and Whiteley, SIAM J. Discrete Math. 9 (1996).
 *
 * A velocity v can begin a motion only if s·D²c(v, v) = 0 for every self-stress
 * s, meaning Jᵀs = 0. If this quadratic form is definite for some s, nothing
 * moves. If there is one self-stress and its form is nondegenerate with both
 * signs, the Morse lemma makes the poses nearby a cone.
 *
 * A mechanism with few pins can also move as a whole. These motions are real and
 * the form vanishes on them, so it is judged on their orthogonal complement. */
export function inspectPose(
  skeleton: Skeleton,
  equations: BarEquations,
  metric: KineticMetric,
  pose: Vector,
  tolerance: number,
): Inspection {
  const { bars, lengths } = skeleton
  const found = rigidity(skeleton, equations, pose, tolerance)
  const motions = orthonormal(metric, found.kernel())
  const stresses = found.stresses()
  const whole = orthonormal(metric, rigidMotions(skeleton, pose))
  const shape = orthonormal(metric, [...whole, ...motions]).slice(whole.length)

  return {
    kind:
      motions.length === 0
        ? 'rigid'
        : classify(shape, stresses, equations, Math.max(1e-6, tolerance)),
    rank: found.rank,
    motions,
    stresses: stresses.map(s => {
      const all = new Float64Array(lengths.length)
      bars.forEach(({ index }, e) => {
        all[index] = s[e]!
      })
      return all
    }),
  }
}

/** The kind of a pose with these changes of shape to first order. */
function classify(
  shape: readonly Vector[],
  stresses: readonly Vector[],
  equations: BarEquations,
  tolerance: number,
): PoseKind {
  if (stresses.length === 0) return 'regular'
  if (shape.length === 0) return 'redundant'
  const second = shape.map(v => shape.map(w => equations.second(v, w)))
  const negligible = tolerance * Math.max(...second.flat().map(largest))
  const signs = stresses.map(s =>
    signature(
      second.map(row => row.map(c => dot(s, c))),
      negligible,
    ),
  )
  if (signs.every(({ plus, minus }) => plus + minus === 0)) return 'redundant'
  if (signs.some(({ plus, minus }) => Math.max(plus, minus) === shape.length)) return 'locked'
  const [first] = signs
  const nondegenerate = first!.plus + first!.minus === shape.length
  return signs.length === 1 && nondegenerate ? 'crossing' : 'undecided'
}

/** How many eigenvalues of a symmetric matrix are above and below zero. Adding
 * a large multiple of the identity makes them positive, and then they are the
 * singular values. */
function signature(form: readonly (readonly number[])[], negligible: number) {
  const shift = 2 * Math.max(...form.map(row => row.reduce((sum, x) => sum + Math.abs(x), 0)))
  const shifted = matrix(form.map((row, i) => row.map((x, j) => (i === j ? x + shift : x))))
  const eigenvalues = Array.from(shifted.svd().values, x => x - shift)
  return {
    plus: eigenvalues.filter(x => x > negligible).length,
    minus: eigenvalues.filter(x => x < -negligible).length,
  }
}
