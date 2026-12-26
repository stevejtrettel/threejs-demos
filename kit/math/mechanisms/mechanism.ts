import { add, barEquations, dot, largest, type BarEquations, type Vector } from './equations.ts'
import { readGraph, type Graph, type Skeleton } from './graph.ts'
import { inspectPose, type Inspection } from './inspect.ts'
import { kineticMetric, type KineticMetric, type Masses } from './kinetic.ts'
import { poseSolver, type RegularPose } from './pose.ts'
import { rigidity, rigidityMatrix } from './rigidity.ts'

export interface MechanismOptions extends Masses {
  /** A pose with a smaller margin counts as singular. Default 0.001. Margins
   * shrink as bars are added, so a mechanism of many bars can need less. */
  smallestMargin?: number
}

/** Bars and joints with masses. A pose is one list of coordinates, for joint 0,
 * then joint 1, and so on, pins included. */
export interface Mechanism {
  readonly dimension: number
  /** The pose given by the points of the graph. */
  readonly start: Vector
  /** The length of every bar, in the order of the graph. */
  readonly lengths: readonly number[]
  /** The position of each joint. */
  joints(pose: Vector): number[][]
  /** The kinetic metric. The kinetic energy of v is ½ inner(v, v). */
  inner(v: Vector, w: Vector): number
  /** The largest error in any bar, as a length. */
  residual(pose: Vector): number
  /** Correct a rough drawing by Newton's method until every bar has its length.
   * Nothing is promised about which nearby pose this finds. */
  assemble(points: readonly (readonly number[])[]): Vector
  /** The mechanism at one pose. Throws SingularPose. */
  at(pose: Vector, last?: RegularPose): RegularPose
  /** What the bars allow here, singular or not. Raise the tolerance, 10⁻⁹ by
   * default, to ask about a singular pose nearby. */
  inspect(pose: Vector, tolerance?: number): Inspection

  readonly skeleton: Skeleton
  readonly equations: BarEquations
  readonly metric: KineticMetric
}

const rankTolerance = 1e-9

/** Build a mechanism from a graph. Without lengths, the points are its pose.
 * With them, the points are corrected to a pose nearby. */
export function mechanism(
  graph: Graph,
  { smallestMargin = 1e-3, ...masses }: MechanismOptions = {},
): Mechanism {
  const skeleton = readGraph(graph)
  const { dimension, bars, lengths } = skeleton
  const equations = barEquations(skeleton)
  const metric = kineticMetric(skeleton, masses)
  const residual = (pose: Vector) => largest(equations.errors(pose))

  function checkPose(pose: Vector) {
    if (pose.length !== equations.size) {
      throw new RangeError(`Expected ${equations.size} coordinates, ${dimension} for each joint`)
    }
    const scale = Math.max(largest(pose), ...bars.map(bar => bar.length))
    if (!(residual(pose) <= 1e-8 * scale))
      throw new RangeError('Not a pose: some bar has the wrong length')
  }

  function assemble(points: readonly (readonly number[])[]) {
    let pose = Float64Array.from(points.flat())
    if (points.length !== skeleton.joints || pose.length !== equations.size) {
      throw new RangeError(`Expected ${skeleton.joints} points`)
    }
    for (const [i, pin] of skeleton.pinned.entries()) {
      if (pin) pose.set(graph.points[i]!, dimension * i)
    }
    const shortest = Math.min(...bars.map(bar => bar.length))
    let previous = Infinity
    for (let tries = 0; tries < 100; tries++) {
      const errors = equations.errors(pose)
      const error = largest(errors)
      const scale = Math.max(largest(pose), ...bars.map(bar => bar.length))
      if (error === 0 || (error > previous / 2 && error < 1e-13 * scale)) return pose
      previous = error
      const { J, free } = rigidityMatrix(skeleton, equations, pose)
      const step = J.qr({ rtol: rankTolerance }).solve(errors).data
      const shorten = Math.min(1, shortest / 2 / largest(step))
      const change = new Float64Array(pose.length)
      free.forEach((i, p) => {
        change[i] = step[p]!
      })
      pose = add(pose, -shorten, change)
    }
    throw new RangeError('Found no pose near these points')
  }

  const start = graph.lengths ? assemble(graph.points) : Float64Array.from(graph.points.flat())
  const { kind, rank } = inspectPose(skeleton, equations, metric, start, rankTolerance)
  // Dependent bars are harmless when every motion keeps them all. Where that is
  // not known, rely on every bar, so that this pose is refused as singular.
  const everyBar = kind === 'crossing' || kind === 'undecided'
  const solveAt = poseSolver(skeleton, equations, metric, {
    rank: everyBar ? bars.length : rank,
    order: pose => rigidity(skeleton, equations, pose, rankTolerance).order,
    smallestMargin,
  })

  return {
    dimension,
    start,
    lengths,
    residual,
    assemble,
    inner: (v, w) => dot(metric.lower(v), w),
    joints: pose =>
      skeleton.pinned.map((_, i) => Array.from(pose.subarray(dimension * i, dimension * (i + 1)))),
    at(pose, last) {
      checkPose(pose)
      return solveAt(pose, last)
    },
    inspect(pose, tolerance = rankTolerance) {
      checkPose(pose)
      return inspectPose(skeleton, equations, metric, pose, tolerance)
    },
    skeleton,
    equations,
    metric,
  }
}
