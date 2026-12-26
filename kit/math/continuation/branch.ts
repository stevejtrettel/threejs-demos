import type { Differential, Jet, NumericalMap } from '../functions/index.ts'
import type { Vector } from './rows.ts'
import type { LiftSample } from './track.ts'
import type { TrackingOptions } from './transport.ts'

export type Coordinates = ArrayLike<number>

/** Conditions that single out one root when the equations have several. A root
 * that fails them is an error. They hold for questions asked of this branch, and
 * transport to another parameter does not carry them along. */
export interface BranchOptions {
  domain?: (parameter: Vector) => boolean
  accepts?: (root: Vector, parameter: Vector) => boolean
}

/** A root found from the center of a branch, and its derivative with respect to
 * the parameter. That it was found does not prove that it is on the same sheet. */
export interface RootCorrection extends Differential {
  readonly requested: Vector
  /** The parameter at the root, equal to the requested one up to the tolerance. */
  readonly parameter: Vector
  readonly iterations: number
  readonly residual: number
  /** The size of the Newton step that was left over. */
  readonly correction: number
  readonly tolerance: number
  readonly rankTolerance: number
}

/** A root z = value of F(z, w) = 0 at w = base, as a function of w nearby. */
export interface LocalSolution {
  readonly base: Vector
  readonly value: Vector
  /** The function w ↦ z. */
  readonly lift: NumericalMap
  correct(parameter: Coordinates): RootCorrection
  /** The root at base + t direction, as a series in t. */
  series(direction: Coordinates, order: number): Jet
}

export interface Branch extends LocalSolution {
  /** Follow the root along a polygon of parameters. This branch does not change.
   * The one at the far end can do all that this one can. */
  transport(vertices: readonly Coordinates[], options?: TrackingOptions): Transport<this>
}

interface Trace {
  readonly end: LiftSample
  readonly samples: readonly LiftSample[]
  /** The function from time to root. */
  readonly lifted: NumericalMap
  at(t: number): LiftSample
}

export type Transport<B extends Branch = Branch> = Trace &
  (
    | { readonly complete: true; readonly arrival: B }
    | { readonly complete: false; readonly arrival: undefined }
  )
